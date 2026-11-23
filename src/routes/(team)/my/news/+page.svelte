<script lang="ts">
	// Team news: short updates from the coordinators, pinned first then newest. One card each:
	// the title, the day it went out, "New" and "Pinned" in words, then the update itself.
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import NewsList from '#lib/components/team/NewsList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Team news · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Team news"
		lede="Short updates from the coordinators. The newest is at the top, after anything pinned."
	>
		{#snippet actions()}
			{#if data.canEdit}
				<Button href="/admin/news" variant="secondary" icon="edit">Write team news</Button>
			{/if}
		{/snippet}
	</PageHeader>

	<NewsList
		items={data.items}
		emptyTitle="No team news yet"
		emptyText="When a coordinator posts an update, you will find it here and on My Sundays."
	/>
</div>
