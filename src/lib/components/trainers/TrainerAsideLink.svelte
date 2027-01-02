<script lang="ts">
	// One link to the practice screen in the aside of a guide or lesson about a trainer's screen
	// (DESIGN.md "Trainers"). Page chrome only: the guide text is never rewritten. The page
	// decides who sees it (the trainers' own capability).
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import { CHECKING_SHORT, trainerById, type TrainerId } from '#lib/trainers.js';

	let { id }: { id: TrainerId } = $props();
	const t = $derived(trainerById(id)!);
</script>

<Card title="Practice it" sem={t.sem} pad="md">
	<div class="pa-acts">
		<Button variant="secondary" full iconEnd="arrow-right" href={t.href}>{t.action}</Button>
		{#if !page.data.settings.checked[t.id]}
			<span class="chip"><Badge tone="info">{CHECKING_SHORT}</Badge></span>
		{/if}
	</div>
</Card>

<style>
	/* A chip is as wide as its word, in a column where buttons fill the width. */
	.chip {
		display: flex;
	}
</style>
