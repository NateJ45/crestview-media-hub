<script lang="ts">
	// Worship help: the band and choir cards ("Something not right?") and the one place to tell the
	// hub's makers. Cards log nothing: their last step says who to tell.
	import { Button, Card, PageHeader } from '#lib/components/ui/index.js';
	import PanicCards from '#lib/components/panic/PanicCards.svelte';
	import { openFeedback } from '#lib/components/feedback/feedback-state.svelte.js';
	import { bandHelpDeck } from '#lib/band-help.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const help = bandHelpDeck();
	const told = async () => ({
		ok: true,
		message: 'Thank you. Tell the worship leader if it is still not right.'
	});
</script>

<svelte:head>
	<title>Something's wrong? · Worship · Crestview Media &amp; Worship</title>
</svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Something's wrong?"
		lede="Start with a card. If the hub itself is wrong or confusing, tell us from here."
	>
		{#snippet actions()}
			{#if data.canSend}
				<Button variant="secondary" icon="mail" onclick={() => openFeedback()}>
					Tell us what is wrong
				</Button>
			{/if}
		{/snippet}
	</PageHeader>
	<Card title="Band and choir help cards">
		<PanicCards deck={help} report={told} />
	</Card>
</div>
