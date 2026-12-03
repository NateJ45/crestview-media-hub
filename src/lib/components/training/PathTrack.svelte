<script lang="ts">
	// The job path as a track: one node per step, joined by a line, done steps filled with a tick,
	// the next one ringed. Each node is a button (tap, Enter or Space) that opens that step in the
	// list below and moves focus to it. State is never colour alone: a tick for done, "Next" and
	// the step's number in words for screen readers. Sizes and spacing come from the density tokens.
	import Icon from '#lib/components/Icon.svelte';
	import { STEP_SHORT } from '#lib/page-aside.js';
	import type { PathStep } from '#lib/training-paths.js';

	type Step = PathStep & { mark?: unknown };
	let {
		steps,
		nextId = null,
		onpick
	}: {
		steps: Step[];
		nextId?: string | null;
		/** Called with the step id; the page opens it. */
		onpick: (id: string) => void;
	} = $props();
	const state = (s: Step) => (s.mark ? 'done' : s.id === nextId ? 'next' : 'todo');
	const words = { done: 'done', next: 'the next one', todo: 'still to do' } as const;
</script>

<nav class="track" aria-label="Steps in this path" data-tour="path-track">
	<ol>
		{#each steps as s, i (s.id)}
			{@const st = state(s)}
			<li class={st}>
				<button
					type="button"
					class="node"
					aria-controls="step-{s.id}"
					aria-current={st === 'next' ? 'step' : undefined}
					onclick={() => onpick(s.id)}
				>
					<span class="dot" aria-hidden="true">
						{#if st === 'done'}<Icon name="check" size={20} stroke={2.6} />{:else}{i + 1}{/if}
					</span>
					<span class="lbl" aria-hidden="true">{STEP_SHORT[s.kind]}</span>
					<span class="visually-hidden">
						Step {i + 1} of {steps.length}, {s.title}, {words[st]}. Opens the step.
					</span>
				</button>
			</li>
		{/each}
	</ol>
</nav>

<style>
	.track ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
	}
	li {
		position: relative;
		flex: 1 1 4.5rem;
		min-width: 0;
	}
	/* The line runs from the centre of one node to the centre of the next. */
	li:not(:last-child)::after {
		content: '';
		position: absolute;
		top: var(--s-6);
		left: 50%;
		width: 100%;
		height: 4px;
		margin-top: calc(var(--s-h) * -1);
		border-radius: var(--r-hair);
		background: var(--sf2);
		z-index: 0;
	}
	li.done:not(:last-child)::after {
		background: var(--ok);
	}
	.node {
		position: relative;
		z-index: 1;
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-1);
		padding: 0 0 var(--s-1);
		border: 0;
		background: transparent;
		color: var(--ink2);
		font: inherit;
		cursor: pointer;
		border-radius: var(--r-sm);
	}
	.dot {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		font-weight: var(--w-bold);
		font-size: var(--t-md);
		font-variant-numeric: tabular-nums;
		background: var(--sf);
		color: var(--ink2);
		--own-shadow: inset 0 0 0 3px var(--ln2);
		box-shadow: var(--own-shadow);
		transition:
			transform var(--dur-1) var(--press),
			background-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	.done .dot {
		background: var(--okbg);
		color: var(--ok);
		--own-shadow: inset 0 0 0 3px var(--ok);
		box-shadow: var(--own-shadow);
	}
	.next .dot {
		color: var(--job, var(--sky));
		--own-shadow: inset 0 0 0 4px var(--job, var(--sky));
		box-shadow: var(--own-shadow);
	}
	.lbl {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.next .lbl {
		color: var(--ink);
	}
	.node:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	@media (hover: hover) {
		.node:hover .dot {
			transform: scale(1.06);
		}
	}
	.node:active .dot {
		transform: scale(0.96);
	}
	@media (prefers-reduced-motion: reduce) {
		.dot {
			transition: none;
		}
	}
</style>
