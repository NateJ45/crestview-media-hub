<script lang="ts">
	// Gear's views: the list of every item, the booth map, the upkeep schedule and the wishlist.
	// ui/Tabs, never a second menu.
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
