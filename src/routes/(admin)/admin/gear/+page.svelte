<script lang="ts">
	// Gear for leaders: the inventory table (`GearAdmin`, DESIGN.md "Gear list"). The header holds
	// the one job (Add gear), Booth maps beside it, and stickers and plans in a menu.
	import { Button, Menu } from '#lib/components/ui/index.js';
	import { plural } from '#lib/format.js';
	import GearAdmin from '#lib/components/gear/GearAdmin.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let list = $state<ReturnType<typeof GearAdmin>>();

	const needing = $derived(
		data.items.filter((i) => i.state !== 'working' || !!data.faults[i.id]).length
	);
	const beside = [
		{ label: 'Print stickers', icon: 'print' as const, href: '/admin/gear/stickers' },
		{ label: 'Plans', icon: 'edit' as const, href: '/admin/gear/plans' }
	];
</script>

<AdminHeader
	status="{plural(data.items.length, 'item')}, {needing
		? `${needing} needing attention`
		: 'all working'}."
	primary={{ label: 'Add gear', icon: 'plus', onclick: () => list?.add() }}
	phoneMenu={[{ label: 'Booth maps', icon: 'layers', href: '/admin/gear/map' }, ...beside]}
>
	{#snippet actions()}
		<Menu icon="more" label="More for gear" items={beside} />
		<Button variant="secondary" icon="layers" href="/admin/gear/map">Booth maps</Button>
	{/snippet}
</AdminHeader>

<GearAdmin
	bind:this={list}
	items={data.items}
	archived={data.archived}
	faults={data.faults}
	ports={data.ports}
	portStamps={data.portStamps}
	guides={data.guides}
	photos={data.photos}
	library={data.library}
	message={form && 'message' in form ? String(form.message) : null}
/>
