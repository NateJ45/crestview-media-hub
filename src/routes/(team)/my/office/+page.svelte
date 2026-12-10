<script lang="ts">
	import OfficeReader from '#lib/components/faith/OfficeReader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.reading?.name ?? 'Daily Office'} · Crestview Media &amp; Worship</title>
</svelte:head>

<OfficeReader {data} />
