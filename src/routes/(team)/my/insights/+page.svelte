<script lang="ts">
	import InsightsView from '#lib/components/team/InsightsView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Insights · Crestview Media &amp; Worship</title></svelte:head>

<InsightsView {data} />
