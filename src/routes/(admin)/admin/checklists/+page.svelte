<script lang="ts">
	// Checklists as a list template: one row per service and job, with where it stands (live,
	// unpublished changes, draft, or still the Sheet's copy), its steps and who changed it last.
	// The row opens the editor. The one-time "Bring them in from the Sheet" is the page's action
	// while any are still only in the Sheet.
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let importing = $state(false);

	const jobs = { Sound: 'sound', ProPresenter: 'pp', Stream: 'stream', Camera: 'cam' } as const;
	const stateWords = {
		live: { label: 'Live', tone: 'ok' },
		changes: { label: 'Unpublished changes', tone: 'warn' },
		draft: { label: 'Draft, not live yet', tone: 'neutral' },
		sheet: { label: 'From the Sheet', tone: 'neutral' }
	} as const;

	type Row = (typeof data.slots)[number];
	let view = $state('all');
	const rows = $derived(data.slots.filter((c) => view === 'all' || c.service === view));
	const columns: Column<Row>[] = [
		{ key: 'role', label: 'Job', type: 'job', job: (c) => jobs[c.role as keyof typeof jobs] },
		{ key: 'service', label: 'Service' },
		{
			key: 'state',
			label: 'State',
			type: 'chip',
			value: (c) => stateWords[c.state].label,
			tone: (c) => stateWords[c.state].tone
		},
		{
			key: 'steps',
			label: 'Steps',
			type: 'number',
			value: (c) => c.steps.length
		},
		{
			key: 'edited',
			label: 'Last edited',
			value: (c) =>
				c.editedBy && c.editedAt
					? `${c.editedBy}, ${fmtAgo(c.editedAt)}`
					: c.state === 'sheet'
						? 'Not in the hub yet'
						: ''
		}
	];
	const status = $derived(
		`${data.slots.length} checklists. Volunteers see the published version on their Sunday checklist.`
	);
</script>

<ContentList
	{status}
	{rows}
	{columns}
	rowKey={(c) => c.slug}
	caption="Checklists by service and job"
	href={(c) => (c.state !== 'sheet' || !c.inSheet ? `/admin/checklists/${c.slug}` : null)}
	searchLabel="Search checklists"
	searchHint="Service or job"
	searchText={(c) => `${c.service} ${c.role}`}
	views={[
		{ value: 'all', label: 'All' },
		{ value: 'Traditional', label: 'Traditional' },
		{ value: 'Contemporary', label: 'Contemporary' }
	]}
	bind:view
	viewLegend="Which service"
>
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
	{#snippet before()}
		{#if data.canImport}
			<p class="measure">
				Some checklists are still only in the Sheet. Bringing them in copies each job's steps into
				the hub, word for word, and makes them live. After that you edit them here. Ticks people
				have already made stay ticked.
			</p>
		{/if}
		{#if form?.message}<Notice>{form.message}</Notice>{/if}
	{/snippet}
</ContentList>
