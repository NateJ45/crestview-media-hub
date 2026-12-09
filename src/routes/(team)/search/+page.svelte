<script lang="ts">
	import SearchPage from '#lib/components/search/SearchPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Search · Crestview Media &amp; Worship</title></svelte:head>

<SearchPage {data} />
