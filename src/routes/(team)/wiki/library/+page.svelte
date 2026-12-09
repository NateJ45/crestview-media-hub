<script lang="ts">
	import Browse from '#lib/components/library/Browse.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Documents and manuals · Crestview Media &amp; Worship</title></svelte:head>

<Browse {data} />
