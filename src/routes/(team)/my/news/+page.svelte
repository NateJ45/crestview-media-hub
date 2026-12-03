<script lang="ts">
	// Team news: short updates from the leaders, pinned first then newest. One card each: the
	// title, "New" and "Pinned" in words, the update (clamped, Read more) and a footer line with
	// the day and who it is for. "Write team news" is in the header menu (by capability).
	import { PageHeader } from '#lib/components/ui/index.js';
	import NewsList from '#lib/components/team/NewsList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Team news · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Team news"
		lede="Short updates from the leaders. The newest is at the top, after anything pinned."
		menu={data.canEdit
			? [{ label: 'Write team news', href: '/admin/news', icon: 'edit' }]
			: undefined}
	/>

	<NewsList
		items={data.items}
		emptyTitle="No team news yet"
		emptyText="When a leader posts an update, you will find it here and on My Sundays."
	/>
</div>
