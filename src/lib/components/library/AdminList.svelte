<script lang="ts">
	import { Button, Card, Chip, ChipRow, EmptyState, ListRow } from '#lib/components/ui/index.js';
	// Every document, to open and change. Views: all, the ones a search cannot look inside yet,
	// coordinator-only, and the archive.
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Notice from '#lib/components/content/Notice.svelte';
	import LibrarySwitch from './LibrarySwitch.svelte';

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
			d.visibility === 'coordinators' ? 'Leaders only' : '',
			d.file && !d.hasText ? 'Needs typing' : ''
		]
			.filter(Boolean)
			.join(' · ');
</script>

<LibrarySwitch current="documents" admin active={view === '' ? 0 : 1}>
	{#snippet extra()}
		<div class="views" data-tour="library-views">
			<ChipRow label="Which documents">
				{#each VIEWS as v (v.id)}
					<Chip
						label={v.label}
						href={v.id ? `/admin/wiki/library?view=${v.id}` : '/admin/wiki/library'}
						selected={view === v.id}
					/>
				{/each}
			</ChipRow>
		</div>
	{/snippet}
</LibrarySwitch>

{#if message}<Notice>{message}</Notice>{/if}

<Card
	tour="library-docs"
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
