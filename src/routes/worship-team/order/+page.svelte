<script lang="ts">
	// The order of service, as a run sheet, for the worship team. No use counts are sent.
	import OrderSheet from '#lib/components/team/OrderSheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<OrderSheet
	{data}
	back={{ href: '/worship-team', label: 'Overview' }}
	worship
	live={data.live}
	starts={data.starts}
/>
