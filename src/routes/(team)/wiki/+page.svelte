<script lang="ts">
	import { can } from '#lib/capabilities.js';
	// Guides home, an Academy view for the team and worship team (church staff off the rota
	// get the plain "Guides" header): search first, then what to do when something is wrong, then
	// the sections and what changed lately. On a phone the search is a full-width pill under the
	// chips (the header action from 1024px) and "Recently updated" shows three rows (wave 2.8).
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import SectionCards from '#lib/components/wiki/SectionCards.svelte';
	import TroubleRows from '#lib/components/wiki/TroubleRows.svelte';
	import LibrarySwitch from '#lib/components/library/LibrarySwitch.svelte';
	import { hasAcademy } from '#lib/team.js';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import SearchPill from '#lib/components/wiki/SearchPill.svelte';
	import { Button, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { flattenTree, recentlyUpdated, relativeDate } from '#lib/wiki/reader.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const all = $derived(flattenTree(data.tree));
	// The section's own front page is not a fix, so it stays out of the list.
	const fixes = $derived(
		all.filter((p) => p.area === 'troubleshooting' && !all.some((q) => q.parentId === p.id))
	);
	const recent = $derived(recentlyUpdated(all, 5));
	const academy = $derived(hasAcademy(data.myRoles));
	const lede = 'Step-by-step help for Sunday mornings, written by the people who run them.';
	const canEdit = $derived(can(data.myRoles, 'worship.guides'));
</script>

<svelte:head><title>Guides · Crestview Media Team</title></svelte:head>

{#snippet search()}
	{#if data.tree.length}
		<span class="head-search">
			<Button data-tour="guides-search" icon="search" onclick={() => openSearch()}>
				Search the guides
			</Button>
		</span>
	{/if}
{/snippet}

{#if academy}
	<AcademyHeader current="/my/learn/library" title="Guides" {lede} actions={search} />
{:else}
	<PageHeader title="Guides" {lede} actions={search} />
{/if}

{#if can(data.myRoles, 'library.read')}
	<LibrarySwitch current="guides" />
{/if}

{#if data.tree.length}
	<SearchPill />
{/if}

{#if data.tree.length === 0}
	<Card pad="lg" label="No guides">
		<EmptyState title="No guides yet" icon="book">
			When the leaders write the first guide, it shows here.
			{#snippet action()}
				{#if canEdit}
					<Button href="/admin/wiki/new">Write the first guide</Button>
				{:else}
					<Button variant="secondary" href={academy ? '/my/learn' : '/my'}>
						{academy ? 'Back to the Academy' : 'Back to My Sundays'}
					</Button>
				{/if}
			{/snippet}
		</EmptyState>
	</Card>
{:else}
	<div class="board">
		{#if fixes.length}
			<TroubleRows {fixes} door={can(data.myRoles, 'gear.read')} />
		{/if}

		<SectionCards tree={data.tree} {academy} />

		{#if recent.length}
			<Card tour="guides-recent" title="Recently updated" pad="flush">
				<ul class="ui-list recent">
					{#each recent as p (p.id)}
						<ListRow
							title={p.title}
							meta={`${relativeDate(p.updatedAt)}${p.updatedBy && p.updatedBy !== 'Import' ? `, by ${p.updatedBy}` : ''}`}
							href="/wiki/{p.slug}"
						/>
					{/each}
				</ul>
			</Card>
		{/if}
	</div>
{/if}

<style>
	.board {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
	}
	/* The header's search button shows from 1024px; under that the pill (wiki/SearchPill). */
	.head-search {
		display: none;
	}
	@media (min-width: 1024px) {
		.head-search {
			display: contents;
		}
	}
	/* Three recent rows on a phone, five from 1024px. */
	@media (max-width: 1023.98px) {
		.recent > :global(li:nth-child(n + 4)) {
			display: none;
		}
	}
</style>
