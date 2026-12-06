<script lang="ts">
	import {
		Button,
		Card,
		Chip,
		ChipRow,
		EmptyState,
		Field,
		ListRow,
		Toolbar
	} from '#lib/components/ui/index.js';
	// Every document, to open and change, under one toolbar: counted views (all, the ones a
	// search cannot look inside yet, leaders only, the archive), then a search that filters as
	// you type. The guides are one button away in the page header.
	import { enhance } from '$app/forms';
	import { menuAction } from '#lib/forms/enhance.js';
	import { page } from '$app/state';
	import Notice from '#lib/components/content/Notice.svelte';

	import {
		datedWords,
		LIBRARY_KIND_WORDS,
		LIBRARY_STATUS_WORDS,
		type LibraryCard
	} from '#lib/library.js';

	let {
		data,
		message = null
	}: {
		data: { docs: LibraryCard[]; archived: LibraryCard[] };
		message?: string | null;
	} = $props();

	const VIEWS = [
		{ id: '', label: 'All' },
		{ id: 'typing', label: 'Needs typing' },
		{ id: 'private', label: 'Leaders only' },
		{ id: 'archived', label: 'Archived' }
	];
	const view = $derived(page.url.searchParams.get('view') ?? '');
	const sets = $derived<Record<string, LibraryCard[]>>({
		'': data.docs,
		typing: data.docs.filter((d) => d.file && !d.hasText),
		private: data.docs.filter((d) => d.visibility === 'coordinators'),
		archived: data.archived
	});
	let query = $state('');
	const q = $derived(query.trim().toLowerCase());
	const inView = $derived(sets[view] ?? data.docs);
	const shown = $derived(q ? inView.filter((d) => d.title.toLowerCase().includes(q)) : inView);
	const meta = (d: LibraryCard) =>
		[
			LIBRARY_KIND_WORDS[d.kind],
			d.room,
			datedWords(d.dated),
			d.status === 'current' ? '' : LIBRARY_STATUS_WORDS[d.status],
			d.visibility === 'coordinators' ? 'Leaders only' : '',
			d.file && !d.hasText ? 'Needs typing' : ''
		]
			.filter(Boolean)
			.join(' · ');
</script>

<Toolbar label="Filter the documents">
	{#snippet start()}
		<div data-tour="library-views">
			<ChipRow label="Which documents">
				{#each VIEWS as v (v.id)}
					<Chip
						label={v.label}
						count={sets[v.id]?.length ?? 0}
						href={v.id ? `/admin/wiki/library?view=${v.id}` : '/admin/wiki/library'}
						selected={view === v.id}
						replace
					/>
				{/each}
			</ChipRow>
		</div>
	{/snippet}
	{#snippet search()}
		<Field
			label="Search documents"
			hideLabel
			id="lib-search"
			type="search"
			icon="search"
			placeholder="Search by title"
			autocomplete="off"
			bind:value={query}
		/>
	{/snippet}
</Toolbar>

{#if message}<Notice>{message}</Notice>{/if}

<Card
	tour="library-docs"
	title={VIEWS.find((v) => v.id === view)?.label ?? 'All'}
	figure={shown.length}
	pad={shown.length ? 'flush' : 'md'}
>
	{#if !shown.length}
		{#if q}
			<EmptyState kind="filtered" title="No document matches" onclear={() => (query = '')}>
				Try fewer words, or look in another view.
			</EmptyState>
		{:else if view === 'typing'}
			<EmptyState kind="done" title="Every file can be searched" icon="check">
				A scan or a photo waits here until its words are typed in.
			</EmptyState>
		{:else if view === 'private'}
			<EmptyState title="Nothing is leaders only" icon="note">
				A document marked for leaders shows here, and never to the team.
			</EmptyState>
		{:else if view === 'archived'}
			<EmptyState title="Nothing is archived" icon="note">
				Archived documents wait here until you bring them back.
			</EmptyState>
		{:else}
			<EmptyState title="No documents yet" icon="note">
				{#snippet action()}
					<Button href="/admin/wiki/library/add" icon="plus">Add to the library</Button>
				{/snippet}
				Photograph a page or add a file or a link, and the team can find it in a search.
			</EmptyState>
		{/if}
	{:else if view === 'archived'}
		<ul class="ui-list">
			{#each shown as d (d.id)}
				<ListRow
					title={d.title}
					meta={meta(d)}
					sem="lib-{d.kind}"
					menu={() => ({
						label: d.title,
						groups: [
							[
								{
									label: 'Bring back',
									icon: 'history',
									onselect: () => menuAction('?/unarchive', { id: d.id })
								}
							]
						]
					})}
				>
					{#snippet trailing()}
						<form method="post" action="?/unarchive" use:enhance>
							<input type="hidden" name="id" value={d.id} />
							<Button type="submit" variant="secondary" size="sm">Bring back</Button>
						</form>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	{:else}
		<ul class="ui-list rows">
			{#each shown as d (d.id)}
				<ListRow
					title={d.title}
					meta={meta(d)}
					href="/admin/wiki/library/{d.id}"
					sem="lib-{d.kind}"
				/>
			{/each}
		</ul>
	{/if}
</Card>

<style>
	@media (min-width: 1024px) {
		.rows {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			column-gap: var(--gutter);
		}
		/* Both columns rule their rows alike. */
		.rows > :global(li) {
			border-top: 1px solid var(--ln);
		}
		.rows > :global(li:nth-child(-n + 2)) {
			border-top: 0;
		}
	}
</style>
