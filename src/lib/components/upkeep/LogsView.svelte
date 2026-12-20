<script lang="ts">
	// The Sheet's seven logs as one table (docs/DESIGN.md "Logs and history"): one toolbar row in
	// the table's card with the search and ONE dropdown that says which log is showing and how
	// many entries each holds. Read only: new entries show up as soon as the Sheet has them.
	import type { LogKind } from '#lib/rota-types.js';
	import { page } from '$app/state';
	import { changeSentence, LOGS_NOT_HERE, sundayWords, systemChips } from '#lib/history-words.js';
	import { versionStamp } from '#lib/when-words.js';
	import { syncCheck } from '#lib/sync-words.js';
	import NotHereLine from '#lib/components/admin/NotHereLine.svelte';
	import LogsSystem from '#lib/components/admin/LogsSystem.svelte';
	import { DataTable, EmptyState, Field, FilterBar } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { plural } from '#lib/format.js';
	import UpkeepHead from './UpkeepHead.svelte';
	import type { LogsData } from './types.js';

	let { data: all }: { data: LogsData } = $props();
	const data = $derived(all.logs);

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
	// The Sheet sends stamps (2026-11-15T12:10:00.000Z) and plain days (2026-11-15): say them in church time.
	const said = (v: string) =>
		/^\d{4}-\d{2}-\d{2}T/.test(v)
			? versionStamp(v) || v
			: /^\d{4}-\d{2}-\d{2}$/.test(v)
				? sundayWords(v)
				: v;
	let open = $state<string>('problems');
	const current = $derived(LOGS.find((l) => l.kind === open) ?? LOGS[0]);
	type Row = Record<string, string> & { n: string };
	const rows = $derived<Row[]>(
		(data.logs[current.kind] ?? []).map((r, i) => ({
			...(r as Record<string, string>),
			n: String(i)
		}))
	);
	// The Schedule changes log reads as one sentence first ("Jordan put Sam on Camera, Sun 13 Dec
	// (was nobody)"), then the time; every other log keeps its fields.
	const columns = $derived<Column<Row>[]>(
		current.kind === 'changes'
			? [
					{
						key: 'when',
						label: 'When',
						minWidth: '9rem',
						role: 'secondary',
						value: (r: Row) => said(r.when || '') || 'No date'
					},
					{
						key: 'what',
						label: 'What happened',
						role: 'primary',
						value: (r: Row) => changeSentence(r)
					}
				]
			: current.fields.map(([key, label], i) => ({
					key,
					label,
					minWidth: i === 0 ? '9rem' : wide.has(key) ? '16rem' : undefined,
					role: i === 0 ? ('secondary' as const) : key === main ? ('primary' as const) : undefined,
					value: (r: Row) => said(r[key] || '') || (i === 0 ? 'No date' : '')
				}))
	);
	const chips = $derived.by(() => {
		const times = { checkedAt: page.data.checkedAt ?? '', changedAt: page.data.syncedAt ?? '' };
		const now = page.data.loadedAt ?? 0;
		return systemChips({
			sync: syncCheck(times, now),
			checkedAt: times.checkedAt,
			backup: data.backup,
			now
		});
	});
	const total = $derived(LOGS.reduce((n, l) => n + (data.logs[l.kind]?.length ?? 0), 0));
	const count = (kind: LogKind) => data.logs[kind]?.length ?? 0;
	let q = $state('');
	const shown = $derived.by(() => {
		const words = q.trim().toLowerCase();
		if (!words) return rows;
		return rows.filter((r) => Object.values(r).join(' ').toLowerCase().includes(words));
	});
	// The first column is when it happened: it keeps one line. Long words take the room left.
	const wide = new Set(['what', 'note']);
	// A phone row's title: what happened, else who it is about.
	const main = $derived(current.fields.some(([k]) => k === 'what') ? 'what' : 'name');
</script>

<UpkeepHead
	view="logs"
	views={all.views}
	status="{plural(
		total,
		'entry',
		'entries'
	)} across the seven logs. Newest first, the last 50 of each."
/>

<LogsSystem {chips} />

<DataTable {columns} rows={shown} rowKey={(r) => r.n} caption={current.title}>
	{#snippet toolbar()}
		<FilterBar
			tour="list-tools"
			label="Pick a log and search it"
			searchLabel="Search {current.title.toLowerCase()}"
			placeholder="Search {current.title.toLowerCase()}"
			bind:q
			count={q.trim() ? `${shown.length} of ${plural(rows.length, 'entry', 'entries')}` : undefined}
		>
			{#snippet lead()}
				<Field
					label="Which log"
					hideLabel
					id="log-pick"
					type="select"
					options={LOGS.map((l) => ({ value: l.kind, label: `${l.title} (${count(l.kind)})` }))}
					bind:value={open}
					onchange={() => (q = '')}
				/>
			{/snippet}
		</FilterBar>
	{/snippet}
	{#snippet empty()}
		{#if q.trim()}
			<EmptyState
				kind="filtered"
				title="Nothing in {current.title.toLowerCase()} matches that"
				onclear={() => (q = '')}
			/>
		{:else}
			<EmptyState title="No {current.title.toLowerCase()} yet" icon="list" kind="nobody">
				New entries show up here as soon as they happen.
			</EmptyState>
		{/if}
	{/snippet}
</DataTable>

<NotHereLine>{LOGS_NOT_HERE}</NotHereLine>
