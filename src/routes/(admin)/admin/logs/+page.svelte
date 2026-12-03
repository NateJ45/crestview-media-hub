<script lang="ts">
	// The Sheet's seven logs as one table with a worded filter (which log) and a search over
	// every field. Read only: new entries show up as soon as the Sheet has them.
	import type { LogKind } from '#lib/rota-types.js';
	import { EmptyState } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The contract's fields for each log, in reading order, with plain labels.
	const LOGS: { kind: LogKind; title: string; fields: [string, string][] }[] = [
		{
			kind: 'problems',
			title: 'Problem reports',
			fields: [
				['submitted', 'Sent'],
				['day', 'Sunday'],
				['service', 'Service'],
				['what', 'What happened'],
				['livestream', 'Livestream affected'],
				['name', 'From']
			]
		},
		{
			kind: 'joins',
			title: 'Join requests',
			fields: [
				['submitted', 'Sent'],
				['name', 'Name'],
				['rota', 'Rota name'],
				['services', 'Services'],
				['note', 'Note']
			]
		},
		{
			kind: 'swaps',
			title: 'Swaps',
			fields: [
				['submitted', 'Sent'],
				['name', 'Who'],
				['date', 'Sunday'],
				['freed', 'Jobs freed'],
				['note', 'Note']
			]
		},
		{
			kind: 'changes',
			title: 'Schedule changes',
			fields: [
				['when', 'When'],
				['date', 'Sunday'],
				['job', 'Job'],
				['was', 'Was'],
				['now', 'Now'],
				['by', 'By']
			]
		},
		// Contract 1.9: the Check-in, Training and Availability logs (empty until the Sheet sends
		// them). The Check-in Log's phone column never leaves the Sheet.
		{
			kind: 'checkins',
			title: 'Check-ins',
			fields: [
				['submitted', 'Sent'],
				['name', 'Who'],
				['away', 'Away dates'],
				['services', 'Services'],
				['often', 'Most a month'],
				['contact', 'Best way to reach'],
				['later', 'Later dates'],
				['note', 'Note']
			]
		},
		{
			kind: 'trainings',
			title: 'Training updates',
			fields: [
				['submitted', 'Sent'],
				['name', 'Who'],
				['camera', 'Camera'],
				['sound', 'Sound'],
				['pro', 'ProPresenter'],
				['stream', 'Stream'],
				['note', 'Note']
			]
		},
		{
			kind: 'availability',
			title: 'Away dates sent',
			fields: [
				['submitted', 'Sent'],
				['name', 'Who'],
				['dates', 'Dates away']
			]
		}
	];
	let open = $state<string>('problems');
	const current = $derived(LOGS.find((l) => l.kind === open) ?? LOGS[0]);
	type Row = Record<string, string> & { n: string };
	const rows = $derived<Row[]>(
		(data.logs[current.kind] ?? []).map((r, i) => ({
			...(r as Record<string, string>),
			n: String(i)
		}))
	);
	const columns = $derived<Column<Row>[]>(
		current.fields.map(([key, label]) => ({
			key,
			label,
			value: (r: Row) => r[key] || (key === current.fields[0][0] ? 'No date' : '')
		}))
	);
	const total = $derived(LOGS.reduce((n, l) => n + (data.logs[l.kind]?.length ?? 0), 0));
	const views = $derived(
		LOGS.map((l) => ({ value: l.kind, label: `${l.title} (${data.logs[l.kind]?.length ?? 0})` }))
	);
</script>

<ContentList
	status="{total} entries across the four logs, newest first, the last 50 of each."
	{rows}
	{columns}
	rowKey={(r) => r.n}
	caption={current.title}
	searchLabel="Search {current.title.toLowerCase()}"
	searchText={(r) => Object.values(r).join(' ')}
	{views}
	bind:view={open}
	viewLegend="Which log"
>
	{#snippet empty()}
		<EmptyState title="Nothing here yet" icon="list">
			New entries show up here as soon as the Sheet has them.
		</EmptyState>
	{/snippet}
</ContentList>
