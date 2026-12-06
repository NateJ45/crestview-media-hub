<script lang="ts">
	// Gear's views: the list of every item, the booth map, the upkeep schedule and the wishlist.
	// ui/Tabs, never a second menu. Each view has its own tile in semantics.ts, so every tab
	// carries an icon (Tabs reads it from the tab's path). On one map's pages (`mapId`) the map's
	// own cable schedule is a third view beside List and Map.
	import { Tabs } from '#lib/components/ui/index.js';
	import { cablesHref } from '#lib/gear-map.js';

	let {
		current,
		mapId = ''
	}: {
		current: '/my/gear' | '/my/gear/map' | '/my/gear/upkeep' | '/my/gear/wishlist' | 'cables';
		mapId?: string;
	} = $props();

	const items = $derived([
		{ href: '/my/gear', label: 'List' },
		{ href: '/my/gear/map', label: 'Map' },
		...(mapId ? [{ href: cablesHref(mapId), label: 'Cables', sem: 'gear-cables' }] : []),
		{ href: '/my/gear/upkeep', label: 'Upkeep' },
		{ href: '/my/gear/wishlist', label: 'Wishlist' }
	]);
	const active = $derived(current === 'cables' ? cablesHref(mapId) : current);
</script>

<Tabs {items} current={active} label="Gear views" phone="chips" />
