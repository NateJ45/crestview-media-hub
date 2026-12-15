<script lang="ts">
	// Team directory (docs/REFERENCE.md "Profiles and team directory"): the page is profile/Directory.
	import Directory from '#lib/components/profile/Directory.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Team directory · Crestview Media &amp; Worship</title></svelte:head>

<Directory {data} />
