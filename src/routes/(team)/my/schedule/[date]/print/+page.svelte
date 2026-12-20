<script lang="ts">
	// The order of service on paper, from the service page's Actions menu: the service that was open,
	// or every service of the day, a sheet each. The frame and the way back stay off the paper.
	import { page } from '$app/state';
	import { EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import OrderPrint from '#lib/components/service/order/OrderPrint.svelte';
	import { dayTitle, servicePath } from '#lib/service-page.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const asked = $derived(page.url.searchParams.get('service') ?? '');
	const sheets = $derived.by(() => {
		const one = data.sheets.filter((s) => s.key === asked);
		return one.length ? one : data.sheets;
	});
</script>

<svelte:head>
	<title>Order of service, {dayTitle(data.date)}</title>
</svelte:head>

<div class="page-wrap">
	<div class="screen-only">
		<PageHeader
			title="Print the order"
			back={{ href: servicePath(data.date, 'order'), label: dayTitle(data.date) }}
			primary={sheets.length
				? { label: 'Print', icon: 'print', onclick: () => window.print() }
				: undefined}
		/>
	</div>
	{#each sheets as s (s.key)}
		<OrderPrint about={s.about} rows={s.rows} total={s.total} note={s.note} inPage />
	{:else}
		<EmptyState art="service" title="No order to print yet" icon="list">
			It can be printed once this day has an order of service.
		</EmptyState>
	{/each}
</div>
