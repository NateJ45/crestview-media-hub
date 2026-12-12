<script lang="ts">
	// The booth TV: the whole screen is BoothTv (DESIGN.md "Booth TV").
	import Seo from '#lib/components/Seo.svelte';
	import BoothTv from '#lib/components/live/BoothTv.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo title="Booth TV" noindex />
<BoothTv live={data.live} crew={data.crew} orders={data.orders} counting={data.counting} />
