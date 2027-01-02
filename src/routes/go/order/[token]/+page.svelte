<script lang="ts">
	// The print version of a sent order of service: one sheet of paper, no links into the hub.
	import PaperPage from '#lib/components/go/PaperPage.svelte';
	import OrderPrint from '#lib/components/service/order/OrderPrint.svelte';
	import OrderPrintGone from '#lib/components/service/order/OrderPrintGone.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Order of service · Crestview Media &amp; Worship</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<PaperPage>
	{#if data.state === 'ok'}
		<OrderPrint about={data.about} rows={data.rows} total={data.total} note={data.note} />
	{:else}
		<OrderPrintGone />
	{/if}
</PaperPage>
