<script lang="ts">
	// The view and its CSS live in components/team/NextSunday, so the page carries none.
	import NextSunday from '#lib/components/team/NextSunday.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Next Sunday · Crestview Media &amp; Worship</title></svelte:head>

<NextSunday {data} />
