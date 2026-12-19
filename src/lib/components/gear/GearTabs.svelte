<script lang="ts">
	// Gear's views: the list of every item, the booth map, the upkeep schedule and the wishlist,
	// and, for a leader who may read the fault list (faults.manage), Faults. ui/Tabs, never a
	// second menu. Each view has its own tile in semantics.ts, so every tab carries an icon (Tabs
	// reads it from the tab's path). On one map's pages (`mapId`) the map's own cable schedule is
	// a third view beside List and Map.
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { Tabs } from '#lib/components/ui/index.js';
	import { cablesHref } from '#lib/gear-map.js';

	let {
		current,
		mapId = ''
	}: {
		current:
			| '/my/gear'
			| '/my/gear/map'
			| '/my/gear/upkeep'
			| '/my/gear/wishlist'
			| '/my/gear/faults'
			| 'cables';
		mapId?: string;
	} = $props();

	// Read from the signed-in roles every team page carries, so no page has to pass it down.
	const faults = $derived(!!page.data.myRoles && can(page.data.myRoles, 'faults.manage'));
	const items = $derived([
		{ href: '/my/gear', label: 'List' },
		{ href: '/my/gear/map', label: 'Map' },
		...(mapId ? [{ href: cablesHref(mapId), label: 'Cables', sem: 'gear-cables' }] : []),
		{ href: '/my/gear/upkeep', label: 'Upkeep' },
		{ href: '/my/gear/wishlist', label: 'Wishlist' },
		...(faults ? [{ href: '/my/gear/faults', label: 'Faults' }] : [])
	]);
	const active = $derived(current === 'cables' ? cablesHref(mapId) : current);
</script>

<Tabs {items} current={active} label="Gear views" phone="chips" />
