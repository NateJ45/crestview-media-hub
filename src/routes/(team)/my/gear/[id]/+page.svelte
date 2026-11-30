<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Notice from '#lib/components/content/Notice.svelte';
	import FaultForm from '#lib/components/gear/FaultForm.svelte';
	import GearDetail from '#lib/components/gear/GearDetail.svelte';
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let reporting = $state(false);
	let sent = $state('');
</script>

<svelte:head><title>{data.item.name} · Gear · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader title={data.item.name} back={{ href: '/my/gear', label: 'All gear' }}>
		{#snippet actions()}
			<Button
				type="button"
				icon="alert"
				onclick={() => {
					sent = '';
					reporting = true;
				}}
			>
				Report a fault
			</Button>
			<Button href="/my/help" variant="secondary" icon="bulb">Something's wrong</Button>
		{/snippet}
	</PageHeader>
	{#if sent}<Notice>{sent}</Notice>{/if}
	<GearDetail
		item={data.item}
		guides={data.guides}
		faults={data.faults}
		cards={data.cards}
		documents={data.documents}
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
