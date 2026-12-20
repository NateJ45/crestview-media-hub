<script lang="ts">
	// Feedback triage.
	import FeedbackList from '#lib/components/admin/FeedbackList.svelte';
	import TourCounts from '#lib/components/tours/TourCounts.svelte';
	import ShowMenu from './ShowMenu.svelte';
	import UpkeepHead from './UpkeepHead.svelte';
	import type { FeedbackData } from './types.js';

	let { data }: { data: FeedbackData } = $props();
	const fresh = $derived(data.items.filter((i) => i.state === 'new' && !i.archived).length);
</script>

<UpkeepHead
	menu={false}
	view="feedback"
	views={data.views}
	status={fresh ? `${fresh} new` : 'Nothing new'}
/>

<FeedbackList items={data.items}>
	{#snippet lead()}<ShowMenu view="feedback" views={data.views} />{/snippet}
</FeedbackList>
{#if data.tourCounts}<TourCounts counts={data.tourCounts} />{/if}
