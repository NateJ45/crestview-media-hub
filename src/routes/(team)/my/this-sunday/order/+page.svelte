<script lang="ts">
	// The order, as a run sheet: the shared OrderSheet with the team's back link and use counts.
	import OrderSheet from '#lib/components/team/OrderSheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<OrderSheet
	{data}
	back={{ href: '/my/this-sunday', label: 'This Sunday' }}
	countUrl="/my/this-sunday/order/use"
	live={data.live}
	starts={data.starts}
/>
