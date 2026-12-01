<script lang="ts">
	import { can } from '#lib/capabilities.js';
	// Guides home, an Academy view for the team and worship team (church staff off the rota
	// get the plain "Guides" header): search first, then what to do when something is wrong, then
	// the sections and what changed lately.
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import SectionIcon from '#lib/components/wiki/SectionIcon.svelte';
	import LibrarySwitch from '#lib/components/library/LibrarySwitch.svelte';
	import { hasAcademy } from '#lib/team.js';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { sectionOf } from '#lib/wiki/sections.js';
	import { Button, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { descendantCount, flattenTree, recentlyUpdated, relativeDate } from '#lib/wiki/reader.js';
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
	const guideWord = (n: number) => `${n} ${n === 1 ? 'guide' : 'guides'}`;
</script>

<svelte:head><title>Guides · Crestview Media Team</title></svelte:head>

{#snippet search()}
	{#if data.tree.length}
		<Button data-tour="guides-search" icon="search" onclick={() => openSearch()}>
			Search the guides
		</Button>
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

{#if data.tree.length === 0}
	<Card pad="lg" label="No guides">
		<EmptyState title="No guides yet" icon="book">
			When the coordinators write the first guide, it shows here.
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
			<Card title="Troubleshooting" tone="warn" pad="flush">
				<ul class="ui-list">
					{#if can(data.myRoles, 'gear.read')}
						<!-- The one help door (DESIGN.md "One help door"). -->
						<ListRow
							title="Something's wrong right now?"
							meta="Quick cards for your job, then these guides"
							href="/my/help"
							sem="act-report"
						/>
					{/if}
					{#each fixes as p (p.id)}
						<ListRow title={p.title} meta={p.summary || undefined} href="/wiki/{p.slug}" />
					{/each}
				</ul>
			</Card>
		{/if}

		<Card tour="guide-sections" title="Browse by section" pad="flush">
			<ul class="ui-list">
				{#each data.tree as n (n.id)}
					{@const count = descendantCount(n)}
					<ListRow
						title={n.title}
						meta={`${n.summary ? `${n.summary} ` : ''}${count ? guideWord(count + 1) : 'One guide'}`}
						href="/wiki/{n.slug}"
					>
						{#snippet leading()}<SectionIcon look={sectionOf(n)} />{/snippet}
					</ListRow>
				{/each}
				{#if academy}
					<ListRow
						title="Churchfront video library"
						meta="Free video training for church sound, camera and stream teams"
						href="/my/learn/library?kind=churchfront"
					/>
				{/if}
			</ul>
		</Card>

		{#if recent.length}
			<Card tour="guides-recent" title="Recently updated" pad="flush">
				<ul class="ui-list">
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
