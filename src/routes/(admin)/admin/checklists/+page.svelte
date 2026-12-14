<script lang="ts">
	import { serviceName, jobName } from '#lib/catalog.js';
	import { CONTENT_STATE } from '#lib/semantics.js';
	// Checklists: one toolbar (the services as counted views, then a search) over a table with
	// one row per service and job: where it stands (live, unpublished changes or draft), its
	// steps and who changed it last. The row opens the editor.
	import {
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const jobs = { Sound: 'sound', ProPresenter: 'pp', Stream: 'stream', Camera: 'cam' } as const;
	const stateWords = {
		live: { label: 'Live' },
		changes: { label: 'Unpublished changes' },
		draft: { label: 'Draft, not live yet' }
	} as const;

	type Row = (typeof data.slots)[number];
	let view = $state('all');
	let query = $state('');
	const q = $derived(query.trim().toLowerCase());
	const services = $derived([...new Set(data.slots.map((c) => c.service))]);
	const rows = $derived(
		data.slots.filter(
			(c) =>
				(view === 'all' || c.service === view) &&
				(!q || `${serviceName(c.service)} ${jobName(c.role)}`.toLowerCase().includes(q))
		)
	);
	function clear() {
		query = '';
		view = 'all';
	}
	const columns: Column<Row>[] = [
		{
			key: 'role',
			label: 'Job',
			type: 'job',
			value: (c) => jobName(c.role),
			job: (c) => jobs[c.role as keyof typeof jobs]
		},
		{ key: 'service', label: 'Service', role: 'secondary', value: (c) => serviceName(c.service) },
		{
			key: 'state',
			label: 'For volunteers',
			type: 'chip',
			role: 'status',
			value: (c) => stateWords[c.state].label,
			state: (c) => CONTENT_STATE[c.state]
		},
		{
			key: 'steps',
			label: 'Steps',
			role: 'meta',
			value: (c) => `${c.steps.length} ${c.steps.length === 1 ? 'step' : 'steps'}`
		},
		{
			key: 'edited',
			label: 'Last edited',
			role: 'meta',
			value: (c) => (c.editedBy && c.editedAt ? `${fmtAgo(c.editedAt)} by ${c.editedBy}` : '')
		}
	];
	const status = $derived.by(() => {
		const n = data.slots.length;
		const waiting = data.slots.filter((c) => c.state === 'draft' || c.state === 'changes').length;
		return `${n} ${n === 1 ? 'checklist' : 'checklists'}${waiting ? `: ${waiting} with words not published yet` : ', all live'}.`;
	});
</script>

<ContentHeader {status} />

<Toolbar tour="list-tools" label="Filter the checklists">
	{#snippet start()}
		<ChipRow label="Which service">
			<Chip
				label="All"
				count={data.slots.length}
				selected={view === 'all'}
				onclick={() => (view = 'all')}
			/>
			{#each services as sv (sv)}
				<Chip
					label={serviceName(sv)}
					count={data.slots.filter((c) => c.service === sv).length}
					selected={view === sv}
					onclick={() => (view = sv)}
				/>
			{/each}
		</ChipRow>
	{/snippet}
	{#snippet search()}
		<Field
			label="Search checklists"
			hideLabel
			id="ck-search"
			type="search"
			icon="search"
			placeholder="Search by service or job"
			autocomplete="off"
			bind:value={query}
		/>
	{/snippet}
</Toolbar>

<DataTable
	{columns}
	{rows}
	rowKey={(c) => c.slug}
	caption="Checklists by service and job"
	href={(c) => `/admin/checklists/${c.slug}`}
>
	{#snippet empty()}
		{#if q || view !== 'all'}
			<EmptyState kind="filtered" title="No checklist matches" onclear={clear}>
				Try fewer words, or look at every service.
			</EmptyState>
		{:else}
			<EmptyState title="No checklists yet" icon="check">
				A checklist appears here for each service and job on the rota.
			</EmptyState>
		{/if}
	{/snippet}
</DataTable>
