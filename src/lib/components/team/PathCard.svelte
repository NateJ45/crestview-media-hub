<script lang="ts">
	// "Your path" on My Sundays: the job path you are on as a ring with the next step in words,
	// and one link into it. Your own numbers only; hidden when there is no path in progress.
	import { Button, Card, Ring } from '#lib/components/ui/index.js';
	import { stepsLeftWords } from '#lib/page-aside.js';
	import type { NextStep } from '#lib/server/my-dashboard.js';

	let { step }: { step: NextStep } = $props();
</script>

<Card sem="path" title="Your path" figure={step.label} job={step.tone}>
	<div class="row">
		<Ring
			value={step.done}
			max={step.total}
			label="Steps done on the {step.label} path"
			unit="steps done"
			size={64}
			color="var(--{step.tone})"
		/>
		<p class="words">
			<strong>{stepsLeftWords(step.total - step.done)}</strong>
			<span>Next: {step.title}</span>
		</p>
	</div>
	<Button variant="secondary" href="/my/learn/paths?job={step.job}">Open my path</Button>
</Card>

<style>
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		margin-bottom: var(--s-3);
	}
	.words {
		margin: 0;
		display: grid;
		gap: var(--s-h);
		min-width: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.words strong {
		color: var(--ink);
		font-size: var(--t-md);
	}
</style>
