<script lang="ts">
	import Record from '#lib/components/library/Record.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Record of changes · Crestview Media &amp; Worship</title></svelte:head>

<Record {data} />
