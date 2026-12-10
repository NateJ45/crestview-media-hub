<script lang="ts">
	import { can } from '#lib/capabilities.js';
	// Guides home, an Academy view for the team and worship team (church staff off the rota
	// get the plain "Guides" header). 2026-12-05 polish, after help-centre homes: one wide
	// search field first, then the sections as equal cards in the main column, and a side column
	// with "Something's wrong?", the reader's own unfinished guides and what changed lately.
	// Under 1024px the side column stacks: Something's wrong first, sections, then the rest.
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import GuidesBoard from '#lib/components/wiki/GuidesBoard.svelte';
	import LibrarySwitch from '#lib/components/library/LibrarySwitch.svelte';
	import { hasAcademy } from '#lib/team.js';
	import { Button, Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import { flattenTree, recentlyUpdated } from '#lib/wiki/reader.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const all = $derived(flattenTree(data.tree));
	// The section's own front page is not a fix, so it stays out of the list.
	const fixes = $derived(
		all.filter((p) => p.area === 'troubleshooting' && !all.some((q) => q.parentId === p.id))
	);
	const recent = $derived(recentlyUpdated(all, 5));
	// Only guides in the tree (live and published) are ever named.
	const going = $derived(
		data.reading.going
			.map((r) => ({ page: all.find((p) => p.id === r.pageId), percent: r.percent }))
			.filter((g): g is { page: (typeof all)[number]; percent: number } => !!g.page)
			.slice(0, 3)
	);
	const academy = $derived(hasAcademy(data.myRoles));
	const lede = 'Step-by-step help for Sunday mornings, written by the people who run them.';
	const canEdit = $derived(can(data.myRoles, 'worship.guides'));
</script>

<svelte:head><title>Guides · Crestview Media &amp; Worship</title></svelte:head>

{#if academy}
	<AcademyHeader current="/my/learn/library" title="Guides" {lede} />
{:else}
	<PageHeader title="Guides" {lede} />
{/if}

{#if can(data.myRoles, 'library.read')}
	<LibrarySwitch current="guides" desktopOnly />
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
	<GuidesBoard
		tree={data.tree}
		count={all.length}
		{fixes}
		door={can(data.myRoles, 'gear.read')}
		{academy}
		read={data.reading.read}
		docs={can(data.myRoles, 'library.read')}
		{going}
		{recent}
	/>
{/if}
