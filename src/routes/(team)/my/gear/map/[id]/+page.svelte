<script lang="ts">
	import BoothMap from '#lib/components/gear/BoothMap.svelte';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import { mapEditHref } from '#lib/gear-map.js';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{data.map.room} map · Gear · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title={data.map.room}
		status={data.map.name}
		lede="Tap a box to see what feeds it and what it feeds."
		primary={data.canEdit
			? { label: 'Edit this map', icon: 'edit', href: mapEditHref(data.map.id) }
			: undefined}
	/>
	<GearTabs current="/my/gear/map" mapId={data.map.id} />
	<BoothMap
		map={data.map}
		photos={data.photos}
		ports={data.ports}
		cards={data.cards}
		pick={data.pick}
		trace={data.trace}
		plans={data.plans}
		plan={data.plan}
		canSuggest={data.canSuggest}
		suggestProblem={form && 'suggest' in form ? form.suggest : null}
	/>
</div>
