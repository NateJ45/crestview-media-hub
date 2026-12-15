<script lang="ts">
	// The live page of one date: the bridge (boards, run strip, inspector) lives in SundayBridge so
	// the page carries no CSS of its own.
	import SundayBridge from '#lib/components/team/SundayBridge.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Live · Crestview Media &amp; Worship</title></svelte:head>

<SundayBridge {data} />
