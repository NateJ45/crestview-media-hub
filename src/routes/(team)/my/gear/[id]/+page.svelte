<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Notice from '#lib/components/content/Notice.svelte';
	import FaultForm from '#lib/components/gear/FaultForm.svelte';
	import GearDetail from '#lib/components/gear/GearDetail.svelte';
	import GearState from '#lib/components/gear/GearState.svelte';
	import KitPanel from '#lib/components/gear/KitPanel.svelte';
	import OnMap from '#lib/components/gear/OnMap.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let reporting = $state(false);
	let sent = $state('');
</script>

<svelte:head><title>{data.item.name} · Gear · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<!-- "Report a fault" is the page's one job: docked by the thumb on a phone, in the header from 640px. -->
	<PageHeader
		title={data.item.name}
		back={{ href: '/my/gear', label: 'All gear' }}
		primary={data.canReport
			? {
					label: 'Report a fault',
					icon: 'alert',
					onclick: () => {
						sent = '';
						reporting = true;
					}
				}
			: undefined}
	>
		{#snippet meta()}
			<GearState state={data.item.state} />
		{/snippet}
	</PageHeader>
	{#if sent}<Notice>{sent}</Notice>{/if}
	{#if data.kit}
		<KitPanel
			itemId={data.item.id}
			job={data.item.job}
			loan={data.kit.loan}
			today={data.kit.today}
			canTake={data.kit.canTake}
			leader={data.kit.leader}
		/>
	{/if}
	<OnMap maps={data.maps} impact={data.impact} />
	<GearDetail
		item={data.item}
		guides={data.guides}
		faults={data.faults}
		cards={data.cards}
		documents={data.documents}
		photo={data.photo}
		nearby={data.nearby}
	/>
</div>

<FaultForm
	bind:open={reporting}
	itemName={data.item.name}
	onsent={(message) => {
		sent = message;
		void invalidateAll();
	}}
/>
