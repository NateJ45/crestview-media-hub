<script lang="ts">
	// Every document, to open and change. Views: all, the ones a search cannot look inside yet,
	// coordinator-only, and the archive.
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Notice from '#lib/components/content/Notice.svelte';
	import FilterChip from '#lib/components/library/FilterChip.svelte';
	import LibrarySwitch from '#lib/components/library/LibrarySwitch.svelte';
	import { Button, Card, EmptyState, ListRow } from '#lib/components/ui/index.js';
	import {
		datedWords,
		LIBRARY_KIND_WORDS,
		LIBRARY_STATUS_WORDS,
		type LibraryCard
	} from '#lib/library.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const VIEWS = [
		{ id: '', label: 'All' },
		{ id: 'typing', label: 'Needs typing' },
		{ id: 'private', label: 'Coordinators only' },
		{ id: 'archived', label: 'Archived' }
	];
	const view = $derived(page.url.searchParams.get('view') ?? '');
	const shown = $derived(
		view === 'archived'
			? data.archived
			: view === 'typing'
				? data.docs.filter((d) => d.file && !d.hasText)
				: view === 'private'
					? data.docs.filter((d) => d.visibility === 'coordinators')
					: data.docs
	);
	const meta = (d: LibraryCard) =>
		[
			LIBRARY_KIND_WORDS[d.kind],
			d.room,
			datedWords(d.dated),
			d.status === 'current' ? '' : LIBRARY_STATUS_WORDS[d.status],
			d.visibility === 'coordinators' ? 'Coordinators only' : '',
			d.file && !d.hasText ? 'Needs typing' : ''
		]
			.filter(Boolean)
			.join(' · ');
</script>

<AdminHeader title="Documents and manuals" lede="Add what is on paper, and keep it up to date.">
	{#snippet actions()}
		<Button href="/admin/wiki/library/add" icon="plus">Add to the library</Button>
		<Button href="/wiki/library" variant="secondary">See it as the team does</Button>
	{/snippet}
</AdminHeader>
<LibrarySwitch current="documents" admin />

{#if form?.message}<Notice>{form.message}</Notice>{/if}

<nav class="views" aria-label="Which documents">
	{#each VIEWS as v (v.id)}
		<FilterChip
			label={v.label}
			href={v.id ? `/admin/wiki/library?view=${v.id}` : '/admin/wiki/library'}
			selected={view === v.id}
		/>
	{/each}
</nav>

<Card
	title={VIEWS.find((v) => v.id === view)?.label ?? 'All'}
	figure={shown.length}
	pad={shown.length ? 'flush' : 'md'}
>
	{#if !shown.length}
		<EmptyState title="Nothing here" icon="check">
			{view === 'typing' ? 'Every file can be searched.' : 'No documents in this view.'}
		</EmptyState>
	{:else if view === 'archived'}
		<ul class="ui-list">
			{#each shown as d (d.id)}
				<ListRow title={d.title} meta={meta(d)} sem="lib-{d.kind}">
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
	.views {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-bottom: var(--s-4);
	}
	@media (min-width: 1100px) {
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
