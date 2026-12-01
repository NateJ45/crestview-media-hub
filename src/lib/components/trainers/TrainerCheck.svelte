<script lang="ts">
	// A trainer's Check yourself when it is a Practice drill of its own page (slides and stream):
	// what the drill asks and one button. Its results and small capped XP stay with Practice.
	// Opt in, never a nudge (DESIGN.md "Trainers").
	import { Button, Card } from '#lib/components/ui/index.js';
	import { drillById, drillHref } from '#lib/practice/drills.js';
	import type { Trainer } from '#lib/trainers.js';

	let { trainer, note }: { trainer: Pick<Trainer, 'drill' | 'sem'>; note?: string } = $props();

	const drill = $derived(drillById(trainer.drill)!);
</script>

<Card title="Check yourself: {drill.title}" sem={trainer.sem} pad="md">
	<div class="check">
		<p>{drill.how}{note ? ` ${note}` : ''} Play it whenever you like; nobody is asked to.</p>
		<p class="small">
			It is one of the Practice drills, so a round counts toward your own XP like the others, up to
			three rounds a week. Only you see your score.
		</p>
		<Button href={drillHref(drill)} iconEnd="arrow-right">Start {drill.title.toLowerCase()}</Button>
	</div>
</Card>

<style>
	.check {
		display: grid;
		gap: var(--s-3);
		justify-items: start;
		max-width: 44rem;
	}
	.check p {
		margin: 0;
	}
	.small {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
