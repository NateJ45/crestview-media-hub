<script lang="ts">
	// One "Open the ... trainer" link in the aside of a guide or lesson about a trainer's screen
	// (DESIGN.md "Trainers"). Page chrome only: the guide text is never rewritten. The page
	// decides who sees it (the trainers' own capability).
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import { CHECKING_CHIP, trainerById, type TrainerId } from '#lib/trainers.js';

	let { id }: { id: TrainerId } = $props();
	const t = $derived(trainerById(id)!);
</script>

<Card title="Practise on a practice screen" sem={t.sem} pad="md">
	<div class="pa-acts">
		<Button variant="secondary" full iconEnd="arrow-right" href={t.href}>{t.aside}</Button>
		{#if !page.data.settings.checked[t.id]}<Badge tone="info">{CHECKING_CHIP}</Badge>{/if}
	</div>
</Card>
