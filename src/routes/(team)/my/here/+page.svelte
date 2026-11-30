<script lang="ts">
	// What the booth QR code opens: the same "I'm here" button as the next-shift card. Opening
	// this page records nothing (the check-in is a signed-in tap, never a GET).
	import { Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import HereButton from '#lib/components/team/HereButton.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const here = $derived(data.here);
	const waiting = $derived(!!here && !here.checkedInAt && Date.now() < Date.parse(here.opensAt));
	const over = $derived(!!here && !here.checkedInAt && Date.now() > Date.parse(here.closesAt));
</script>

<svelte:head><title>I'm here · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col narrow">
	<PageHeader
		title="I'm here"
		lede="Tap once when you get to the booth so the coordinators know."
	/>
	<div class="measure">
		<Card pad="lg" label="Booth check-in">
			{#if !here}
				<EmptyState title="You're not on today's rota" icon="calendar">
					There is nothing to check in to. If that looks wrong, tell a coordinator.
				</EmptyState>
			{:else if waiting}
				<EmptyState title="Check-in opens at {here.opensWords}" icon="clock">
					Come back when you get to the booth.
				</EmptyState>
			{:else if over}
				<EmptyState title="Today's services are over" icon="check">
					Thank you for serving.
				</EmptyState>
			{:else}
				<HereButton {here} source={data.viaQr ? 'qr' : 'button'} />
			{/if}
		</Card>
	</div>
</div>
