<script lang="ts">
	// "Your next learning step" on My Sundays: the first unticked step of a path you are on,
	// and a way into /my/learn. The page leaves it out when there is no step.
	import { Badge, Button, Card, ProgressBar } from '#lib/components/ui/index.js';
	import type { NextStep } from '#lib/server/my-dashboard.js';

	let { step }: { step: NextStep } = $props();
</script>

<Card title="Your next learning step">
	<div class="ls">
		<p class="kind"><Badge tone={step.tone} dot>{step.label}</Badge> {step.kind}</p>
		<p class="title">{step.title}</p>
		<p class="who">{step.who}</p>
		<ProgressBar
			value={step.done}
			max={step.total}
			label="{step.label} path"
			unit="steps done"
			tone={step.tone}
		/>
		<div>
			<Button variant="secondary" href="/my/learn/paths?job={step.job}" iconEnd="arrow-right">
				Open my learning
			</Button>
		</div>
	</div>
</Card>

<style>
	.ls {
		display: grid;
		gap: var(--s-3);
	}
	.ls p {
		margin: 0;
	}
	.kind {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.title {
		font-size: var(--t-lg);
		font-weight: 700;
	}
	.who {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
