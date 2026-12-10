<script lang="ts">
	import FaithPage from '#lib/components/faith/FaithPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Today’s reading · Crestview Media &amp; Worship</title></svelte:head>

<FaithPage {data} />
