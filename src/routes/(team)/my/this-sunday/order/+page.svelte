<script lang="ts">
	// The order, as a run sheet: the shared OrderSheet with the team's back link and use counts.
	// A day picked from the Full rota (?date=) goes back there (to Earlier when it came from it).
	import { page } from '$app/state';
	import OrderSheet from '#lib/components/team/OrderSheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const back = $derived(
		data.picked
			? {
					href: page.url.searchParams.get('back') === 'past' ? '/my/rota?when=past' : '/my/rota',
					label: 'Full rota'
				}
			: { href: '/my/this-sunday', label: 'This Sunday' }
	);
</script>

<OrderSheet
	{data}
	{back}
	countUrl="/my/this-sunday/order/use"
	live={data.live}
	starts={data.starts}
/>
