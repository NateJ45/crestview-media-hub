<script lang="ts">
	// Gear's views: the list of every item, the booth map, the upkeep schedule and the wishlist.
	// ui/Tabs, never a second menu. Each view has its own tile in semantics.ts, so all four tabs
	// carry an icon (Tabs reads it from the tab's path).
	import { Tabs } from '#lib/components/ui/index.js';

	let {
		current
	}: { current: '/my/gear' | '/my/gear/map' | '/my/gear/upkeep' | '/my/gear/wishlist' } = $props();

	const items = [
		{ href: '/my/gear', label: 'List' },
		{ href: '/my/gear/map', label: 'Map' },
		{ href: '/my/gear/upkeep', label: 'Upkeep' },
		{ href: '/my/gear/wishlist', label: 'Wishlist' }
	];
</script>

<Tabs {items} {current} label="Gear views" phone="chips" />
