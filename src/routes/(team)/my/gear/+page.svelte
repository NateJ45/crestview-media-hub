<script lang="ts">
	// The Gear page (a Team item, not an Academy tab): every item as a card, filtered by job and room, with the way to
	// the "Something's wrong" cards on top. A leader (gear.manage; `data.leader` is only sent to them) gets
	// the old /admin/gear controls on the same list: "Add gear" is their one solid button, the rest is in the menu.
	import GearInventory from '#lib/components/gear/GearInventory.svelte';
	import KitOutStrip from '#lib/components/gear/KitOutStrip.svelte';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import { isKitJob } from '#lib/kit.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let list = $state<ReturnType<typeof GearInventory>>();

	const leaderMenu = [
		{ label: "Something's wrong", icon: 'alert' as const, href: '/my/help' },
		{ label: 'Booth maps', icon: 'layers' as const, href: '/my/gear/map?view=manage' },
		{ label: 'Print stickers', icon: 'print' as const, href: '/admin/gear/stickers' },
		{ label: 'Plans', icon: 'edit' as const, href: '/my/gear/map?view=manage#plans' }
	];
</script>

<svelte:head><title>Gear · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Gear"
		status="{data.items.length} {data.items.length === 1 ? 'item' : 'items'}"
		primary={data.leader
			? { label: 'Add gear', icon: 'plus', onclick: () => list?.add() }
			: undefined}
		menu={data.leader ? leaderMenu : undefined}
		phoneMenu={data.av && !data.leader
			? [{ label: "Something's wrong", icon: 'alert', href: '/my/help' }]
			: undefined}
	>
		{#snippet actions()}
			{#if data.av && !data.leader}
				<Button data-tour="gear-wrong" href="/my/help" icon="alert" variant="secondary">
					Something's wrong
				</Button>
			{/if}
		{/snippet}
	</PageHeader>
	{#if data.av}<GearTabs current="/my/gear" />{/if}
	<KitOutStrip
		items={data.items.filter((i) => isKitJob(i.job))}
		loans={data.loans}
		today={data.today}
	/>
	<GearInventory
		bind:this={list}
		items={data.items}
		faults={data.faults}
		photos={{ ...data.photos, ...data.leader?.archivedPhotos }}
		due={data.due}
		today={data.today}
		leader={data.leader}
		canFaults={data.canFaults}
		message={form && 'message' in form ? String(form.message) : null}
	/>
</div>
