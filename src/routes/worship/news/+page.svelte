<script lang="ts">
	// Worship news: short updates for the worship team, pinned first then newest.
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import NewsList from '#lib/components/team/NewsList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Worship news · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Worship news"
		lede="Short updates for the worship team. The newest is at the top, after anything pinned."
	>
		{#snippet actions()}
			{#if data.canWrite}
				<Button href="/admin/news" variant="secondary" icon="edit">Write worship news</Button>
			{/if}
		{/snippet}
	</PageHeader>

	<NewsList
		items={data.items}
		emptyTitle="No worship news yet"
		emptyText="When the worship leader or a media coordinator posts an update, you will find it here."
	/>
</div>
