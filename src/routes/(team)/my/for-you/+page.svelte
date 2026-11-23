<script lang="ts">
	// For you: cover asks for you, your offers, team news you have not read, your Sundays that
	// changed and, for coordinators, new enquiries, open offers and unanswered asks. Newest
	// first, one link each. Opening the page marks everything here as seen.
	import { Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import ForYouList from '#lib/components/team/ForYouList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const status = $derived(
		data.unread
			? `${data.unread} new since you last looked.`
			: data.items.length
				? 'Nothing new since you last looked.'
				: ''
	);
</script>

<svelte:head><title>For you · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="For you"
		lede="Things that need you, newest first. Nothing here is emailed."
		{status}
	/>

	{#if data.items.length}
		<Card pad="flush" title="Newest first" figure={data.items.length}>
			<ForYouList items={data.items} />
		</Card>
	{:else}
		<Card>
			<EmptyState title="Nothing for you right now" icon="inbox">
				<p>
					When a coordinator asks you to cover, posts team news or your Sundays change, it shows
					here.
				</p>
			</EmptyState>
		</Card>
	{/if}
</div>
