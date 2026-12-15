<script lang="ts">
	import { CONTENT_STATE } from '#lib/semantics.js';
	// Team news as a list template: search, Published or Archived, one row per item (state,
	// who it is for, last edited) opening its editor. "Write news" asks for a title in a sheet,
	// starts a draft and opens the editor.
	import { enhance } from '$app/forms';
	import { Button, EmptyState, Field, Sheet } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import RowArchive from '#lib/components/content/RowArchive.svelte';
	import { fmtAgo, fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let title = $state('');
	let starting = $state(false);
	let startOpen = $state(false);
	$effect(() => {
		if (form?.message) startOpen = true;
	});

	const stateWords = {
		live: { label: 'Live' },
		changes: { label: 'Unpublished changes' },
		draft: { label: 'Draft, not live yet' },
		archived: { label: 'Archived' }
	} as const;

	type Row = (typeof data.items)[number];
	let view = $state('published');
	const rows = $derived(view === 'archived' ? data.archived : data.items);
	const columns: Column<Row>[] = [
		{ key: 'title', label: 'News item' },
		{
			key: 'state',
			label: 'State',
			type: 'chip',
			value: (n) => stateWords[n.state].label,
			state: (n) => CONTENT_STATE[n.state]
		},
		{
			key: 'audience',
			label: 'Who it is for',
			value: (n) =>
				n.pinned && n.pinUntil ? `${n.audience}. Pinned to ${fmtDay(n.pinUntil)}` : n.audience
		},
		{ key: 'edited', label: 'Last edited', value: (n) => `${n.editedBy}, ${fmtAgo(n.editedAt)}` },
		{ key: 'act', label: 'Actions', type: 'actions' }
	];
	const status = $derived(
		`${data.items.length} published or drafted${data.archived.length ? `, ${data.archived.length} archived` : ''}.`
	);
</script>

<ContentList
	{status}
	{rows}
	{columns}
	rowKey={(n) => n.slug}
	caption={view === 'archived' ? 'Archived team news' : 'Team news'}
	href={(n) => `/admin/news/${n.slug}`}
	searchLabel="Search team news"
	searchHint="Title or who it is for"
	searchText={(n) => `${n.title} ${n.audience}`}
	views={[
		{ value: 'published', label: 'Published and drafts', count: data.items.length },
		{ value: 'archived', label: 'Archived', count: data.archived.length }
	]}
	bind:view
	viewLegend="Show"
>
	{#snippet primary()}
		{#if data.canStart}
			<Button type="button" icon="plus" onclick={() => (startOpen = true)}>Write news</Button>
		{/if}
	{/snippet}
	{#snippet actions(n)}
		<RowArchive base="/admin/news" slug={n.slug} title={n.title} archived={view === 'archived'} />
	{/snippet}
	{#snippet empty()}
		<EmptyState
			title={view === 'archived' ? 'Nothing is archived' : 'No team news yet'}
			icon="mail"
		>
			{view === 'archived'
				? 'Archived news waits here until you bring it back.'
				: data.canStart
					? 'Start one with Write news. It stays a draft until you publish it.'
					: 'A team added in the hub cannot have news of its own yet. A leader with news for everyone can post it for you.'}
		</EmptyState>
	{/snippet}
</ContentList>

<Sheet bind:open={startOpen} title="Write a news item">
	<form
		id="news-start"
		method="POST"
		action="?/start"
		use:enhance={() => {
			starting = true;
			return async ({ update }) => {
				await update({ reset: false });
				starting = false;
			};
		}}
	>
		<Field
			label="What is it about?"
			id="news-title"
			data-autofocus
			name="title"
			bind:value={title}
			hint="A short title, like: New microphones in the Middle Sanctuary"
			error={form?.message ?? null}
		/>
	</form>
	{#snippet footer()}
		<Button type="submit" form="news-start" disabled={starting}>
			{starting ? 'Starting...' : 'Start writing'}
		</Button>
		<Button type="button" variant="secondary" onclick={() => (startOpen = false)}>Cancel</Button>
	{/snippet}
</Sheet>
