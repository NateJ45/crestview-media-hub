<script lang="ts">
	import { page } from '$app/state';
	import { viewParam } from '#lib/view-param.js';
	import BoothMap from '#lib/components/gear/BoothMap.svelte';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import { mapEditHref } from '#lib/gear-map.js';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// "Walk the signal" from a box (`?walk=`) is read here, never in the load: it only re-slices
	// the map the page already holds.
	const walk = $derived(
		viewParam(
			page.url,
			'walk',
			data.map.boxes.map((b) => b.id),
			''
		)
	);
</script>

<svelte:head><title>{data.map.room} map · Gear · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title={data.map.room}
		status={data.map.name}
		primary={data.canEdit
			? { label: 'Edit this map', icon: 'edit', href: mapEditHref(data.map.id) }
			: undefined}
		menu={data.canEdit
			? [{ label: 'All maps and plans', icon: 'layers', href: '/my/gear/map?view=manage' }]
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
		{walk}
		plans={data.plans}
		plan={data.plan}
		canSuggest={data.canSuggest}
		suggestProblem={form && 'suggest' in form ? form.suggest : null}
	/>
</div>
