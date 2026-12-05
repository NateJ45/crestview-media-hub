<script lang="ts">
	import BoothMap from '#lib/components/gear/BoothMap.svelte';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.map.room} map · Gear · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title={data.map.room}
		status={data.map.name}
		lede="Tap a box to see what feeds it and what it feeds."
	/>
	<GearTabs current="/my/gear/map" />
	<BoothMap map={data.map} photos={data.photos} pick={data.pick} />
</div>
