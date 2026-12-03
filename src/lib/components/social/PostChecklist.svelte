<script lang="ts">
	// The format's checklist: one tick form per step, submitted as you tick.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Card, Hidden } from '#lib/components/ui/index.js';

	let {
		steps,
		ticks,
		run
	}: {
		steps: { id: string; text: string; hint?: string | null }[];
		ticks: string[];
		run: SubmitFunction;
	} = $props();

	const ticked = (id: string) => ticks.includes(id);
	const tickCount = $derived(steps.filter((s) => ticked(s.id)).length);
</script>

<Card title="Checklist" titleId="sp-check" level={2} figure="{tickCount} of {steps.length}">
	<ul class="steps" aria-labelledby="sp-check">
		{#each steps as s (s.id)}
			<li>
				<form method="POST" action="?/tick" use:enhance={run}>
					<Hidden fields={{ step: s.id }} />
					<label class="step">
						<input
							type="checkbox"
							name="on"
							checked={ticked(s.id)}
							onchange={(e) => e.currentTarget.form?.requestSubmit()}
						/>
						<span>
							{s.text}
							{#if s.hint}<span class="hint">{s.hint}</span>{/if}
						</span>
					</label>
				</form>
			</li>
		{/each}
	</ul>
</Card>

<style>
	.steps {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.steps form {
		margin: 0;
	}
	.step {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		min-height: 44px;
		padding: var(--s-2h) 0;
		cursor: pointer;
	}
	.step input {
		width: 20px;
		height: 20px;
		margin-top: var(--s-h);
		flex: none;
		accent-color: var(--acc);
	}
	.hint {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
