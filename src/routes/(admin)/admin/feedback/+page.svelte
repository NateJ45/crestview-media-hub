<script lang="ts">
	// Feedback triage.
	import FeedbackList from '#lib/components/admin/FeedbackList.svelte';
	import TourCounts from '#lib/components/tours/TourCounts.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const fresh = $derived(data.items.filter((i) => i.state === 'new' && !i.archived).length);
</script>

<AdminHeader status={fresh ? `${fresh} new` : 'Nothing new'} />

<FeedbackList items={data.items} />
{#if data.tourCounts}<TourCounts counts={data.tourCounts} />{/if}
