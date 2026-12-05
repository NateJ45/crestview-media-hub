<script lang="ts">
	// Gear's two views: the list of every item and the booth map. ui/Tabs, never a second menu.
	import { Tabs } from '#lib/components/ui/index.js';

	let { current }: { current: '/my/gear' | '/my/gear/map' } = $props();

	const items = [
		{ href: '/my/gear', label: 'List' },
		{ href: '/my/gear/map', label: 'Map' }
	];
</script>

<Tabs {items} {current} label="Gear views" phone="chips" />
