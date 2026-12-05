<script lang="ts">
	// Team news: short updates from the leaders, pinned first then newest. One card each: the
	// title, "New" and "Pinned" in words, the update (clamped, Read more) and a footer line with
	// the day and who it is for. "Write team news" is in the header menu (by capability). In one of
	// two team workspaces (AV Team, Creative) the other team's items follow under their own heading.
	import { PageHeader, SectionHeader } from '#lib/components/ui/index.js';
	import NewsList from '#lib/components/team/NewsList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const all = $derived([...data.items, ...data.others]);
	const fresh = $derived(all.filter((n) => n.unread).length);
	const status = $derived(
		!all.length
			? undefined
			: fresh
				? `${fresh} new`
				: `${all.length} ${all.length === 1 ? 'update' : 'updates'}`
	);
</script>

<svelte:head><title>Team news · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Team news"
		{status}
		lede="Short updates from the leaders. The newest is at the top, after anything pinned."
		menu={data.canEdit
			? [{ label: 'Write team news', href: '/admin/news', icon: 'edit' }]
			: undefined}
	/>

	<NewsList
		index
		items={data.items}
		emptyTitle={data.others.length ? `No news for ${data.teamLabel} yet` : 'No team news yet'}
		emptyText="When a leader posts an update, you will find it here and on My Sundays."
	/>
	{#if data.others.length}
		<SectionHeader title={`For ${data.otherLabel}`} />
		<NewsList items={data.others} level={3} emptyTitle="" emptyText="" />
	{/if}
</div>
