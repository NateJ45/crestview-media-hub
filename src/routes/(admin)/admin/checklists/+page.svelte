<script lang="ts">
	import { CONTENT_STATE } from '#lib/semantics.js';
	// Checklists: one toolbar (the services as counted views, then a search) over a table with
	// one row per service and job: where it stands (live, unpublished changes, draft, or still
	// the Sheet's copy), its steps and who changed it last. The row opens the editor. The
	// one-time "Bring them in from the Sheet" is the page's action while any are still only in
	// the Sheet, with one notice that says what it does.
	import { enhance } from '$app/forms';
	import {
		Button,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let importing = $state(false);

	const jobs = { Sound: 'sound', ProPresenter: 'pp', Stream: 'stream', Camera: 'cam' } as const;
	const stateWords = {
		live: { label: 'Live' },
		changes: { label: 'Unpublished changes' },
		draft: { label: 'Draft, not live yet' },
		sheet: { label: 'From the Sheet' }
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
				(!q || `${c.service} ${c.role}`.toLowerCase().includes(q))
		)
	);
	function clear() {
		query = '';
		view = 'all';
	}
	const columns: Column<Row>[] = [
		{ key: 'role', label: 'Job', type: 'job', job: (c) => jobs[c.role as keyof typeof jobs] },
		{ key: 'service', label: 'Service', role: 'secondary' },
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
			value: (c) =>
				c.editedBy && c.editedAt
					? `${fmtAgo(c.editedAt)} by ${c.editedBy}`
					: c.state === 'sheet'
						? 'Not brought in, so nobody sees it'
						: ''
		}
	];
	const status = $derived.by(() => {
		const n = data.slots.length;
		const sheet = data.slots.filter((c) => c.state === 'sheet').length;
		const waiting = data.slots.filter((c) => c.state === 'draft' || c.state === 'changes').length;
		const parts = [
			sheet ? `${sheet} not brought in yet` : '',
			waiting ? `${waiting} with words not published yet` : ''
		].filter(Boolean);
		return `${n} ${n === 1 ? 'checklist' : 'checklists'}${parts.length ? `: ${parts.join(', ')}` : ', all live'}.`;
	});
</script>

{#snippet primary()}
	{#if data.canImport}
		<form
			method="POST"
			action="?/import"
			use:enhance={() => {
				importing = true;
				return async ({ update }) => {
					await update();
					importing = false;
				};
			}}
		>
			<Button type="submit" disabled={importing}>
				{importing ? 'Bringing them in...' : 'Bring them in from the Sheet'}
			</Button>
		</form>
	{/if}
{/snippet}

<ContentHeader {status} {primary} />

{#if form?.message}<Notice>{form.message}</Notice>{/if}
{#if data.canImport}
	<p class="adm-muted measure">
		Some checklists are only in the Sheet's old copy, and nobody sees them until they are brought
		in. Bringing them in copies each job's steps into the hub, word for word, and makes them live.
		After that you edit them here. Ticks people have already made stay ticked.
	</p>
{/if}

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
					label={sv}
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
	href={(c) => (c.state !== 'sheet' || !c.inSheet ? `/admin/checklists/${c.slug}` : null)}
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
