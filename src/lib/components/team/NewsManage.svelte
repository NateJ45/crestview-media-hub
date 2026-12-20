<script lang="ts">
	// The leaders' Team news list, on the team's own news page (`?manage=1`): search, Published or
	// Archived, one row per item (state, who it is for, last edited) opening its editor at
	// /admin/news/<slug>. "Write news" asks for a title in a sheet, starts a draft and opens the
	// editor (the page's header holds the button and binds `startOpen`). Which items are here, and
	// whether a leader may start one, was decided on the server (news-list-route.ts).
	import { enhance } from '$app/forms';
	import { CONTENT_STATE } from '#lib/semantics.js';
	import {
		Button,
		DataTable,
		EmptyState,
		Field,
		Sheet,
		Toolbar,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import RowArchive from '#lib/components/content/RowArchive.svelte';
	import { fmtAgo, fmtDay } from '#lib/admin-format.js';

	type Item = {
		slug: string;
		title: string;
		state: 'live' | 'changes' | 'draft' | 'archived';
		audience: string;
		pinned: boolean;
		pinUntil: string | null;
		editedBy: string;
		editedAt: string;
	};
	type Manage = { canStart: boolean; items: Item[]; archived: Item[] };

	let {
		manage,
		form,
		startOpen = $bindable(false)
	}: {
		manage: Manage;
		form?: { message?: string; title?: string } | null;
		startOpen?: boolean;
	} = $props();

	let title = $state('');
	let starting = $state(false);
	let view = $state<'published' | 'archived'>('published');
	let query = $state('');
	$effect(() => {
		if (form?.message) startOpen = true;
	});

	const stateWords = {
		live: { label: 'Live' },
		changes: { label: 'Unpublished changes' },
		draft: { label: 'Draft, not live yet' },
		archived: { label: 'Archived' }
	} as const;

	const rows = $derived.by(() => {
		const q = query.trim().toLowerCase();
		const all = view === 'archived' ? manage.archived : manage.items;
		return q ? all.filter((n) => `${n.title} ${n.audience}`.toLowerCase().includes(q)) : all;
	});
	const columns: Column<Item>[] = [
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
</script>

<Toolbar tour="list-tools" label="Filter the list">
	{#snippet start()}
		<ViewMenu
			label="Show"
			options={[
				{ value: 'published', label: 'Published and drafts', count: manage.items.length },
				{ value: 'archived', label: 'Archived', count: manage.archived.length }
			]}
			value={view}
			onpick={(v) => (view = v as typeof view)}
		/>
	{/snippet}
	{#snippet search()}
		<Field
			label="Search team news"
			hideLabel
			id="news-manage-search"
			type="search"
			icon="search"
			placeholder="Title or who it is for"
			autocomplete="off"
			bind:value={query}
		/>
	{/snippet}
</Toolbar>

<DataTable
	{columns}
	{rows}
	rowKey={(n) => n.slug}
	caption={view === 'archived' ? 'Archived team news' : 'Team news'}
	href={(n) => `/admin/news/${n.slug}`}
>
	{#snippet actions(n)}
		<RowArchive base="/admin/news" slug={n.slug} title={n.title} archived={view === 'archived'} />
	{/snippet}
	{#snippet empty()}
		{#if query.trim()}
			<EmptyState kind="filtered" title="No news matches" onclear={() => (query = '')}>
				Try fewer words, or look in the other list.
			</EmptyState>
		{:else}
			<EmptyState
				title={view === 'archived' ? 'Nothing is archived' : 'No team news yet'}
				icon="mail"
			>
				{view === 'archived'
					? 'Archived news waits here until you bring it back.'
					: manage.canStart
						? 'Start one with Write news. It stays a draft until you publish it.'
						: 'A team added in the hub cannot have news of its own yet. A leader with news for everyone can post it for you.'}
			</EmptyState>
		{/if}
	{/snippet}
</DataTable>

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
