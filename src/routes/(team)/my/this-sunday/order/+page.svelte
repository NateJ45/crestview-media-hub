<script lang="ts">
	// The order, as a run sheet: the shared OrderSheet with the team's back link and use counts.
	// A day picked from the Full rota (?date=) goes back there (to Earlier when it came from it).
	import { page } from '$app/state';
	import OrderSheet from '#lib/components/team/OrderSheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// Back to where the day was picked: My Sundays' ticket, This Sunday looking ahead, or the
	// Full rota.
	const back = $derived.by(() => {
		if (!data.picked) return { href: '/my/this-sunday', label: 'This Sunday' };
		const from = page.url.searchParams.get('back');
		if (from === 'home') return { href: '/my', label: 'My Sundays' };
		if (from === 'ahead')
			return { href: `/my/this-sunday?date=${data.picked}`, label: 'This Sunday' };
		return { href: from === 'past' ? '/my/rota?when=past' : '/my/rota', label: 'Full rota' };
	});
</script>

<OrderSheet
	{data}
	{back}
	countUrl="/my/this-sunday/order/use"
	live={data.live}
	starts={data.starts}
/>
