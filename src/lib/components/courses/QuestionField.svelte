<script lang="ts">
	// One question as a form field, shared by the final exam and the lesson checks.
	// one: radios. many: checkboxes ("Choose all that apply"). order: the choices in a list with
	// Move up and Move down buttons (no drag needed, WCAG 2.5.7); the current order always rides
	// along as hidden inputs, so the form works without scripts too (the buttons need them).
	// `answers` holds what the person has given, by question id: an index, a list of indexes, or
	// the choice words in the current order. An order question always has an order, so it counts
	// as answered from the start.
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { Given, PublicQuestion } from '#lib/courses.js';

	let {
		q,
		answers = $bindable(),
		label,
		focusId,
		slide = false
	}: {
		q: PublicQuestion;
		answers: Record<string, Given | undefined>;
		/** "Question 2 of 8": the small line above the prompt. */
		label: string;
		/** id of the label line, so a stepper can move focus to the question. */
		focusId?: string;
		/** The one-at-a-time stepper slides this question in. */
		slide?: boolean;
	} = $props();

	let ready = $state(false);
	onMount(() => (ready = true));

	const picked = $derived(answers[q.id]);
	const order = $derived(q.type === 'order' ? ((picked as string[] | undefined) ?? q.choices) : []);
	let note = $state('');

	function toggle(ci: number) {
		const have = (Array.isArray(picked) ? (picked as number[]) : []).slice();
		const at = have.indexOf(ci);
		if (at >= 0) have.splice(at, 1);
		else have.push(ci);
		answers[q.id] = have.sort((a, b) => a - b);
	}

	function move(i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= order.length) return;
		const next = [...order];
		[next[i], next[j]] = [next[j], next[i]];
		answers[q.id] = next;
		note = `${next[j]} is now number ${j + 1} of ${next.length}.`;
		// The list re-renders in the new order; keep the keyboard on the same item's button.
		// At the top or bottom that button is now disabled, so fall back to its partner.
		requestAnimationFrame(() => {
			const btn = (dir: string) =>
				document.querySelector<HTMLButtonElement>(`[data-mv="${CSS.escape(q.id)}:${dir}:${j}"]`);
			const same = btn(by < 0 ? 'up' : 'down');
			(same && !same.disabled ? same : btn(by < 0 ? 'down' : 'up'))?.focus();
		});
	}
</script>

<fieldset class="q" class:slide={slide && ready}>
	<legend>
		<span class="qn" id={focusId} tabindex="-1">{label}</span>
		<span class="prompt">{q.prompt}</span>
	</legend>
	{#if q.type === 'many'}
		<p class="hint">Choose all that apply.</p>
		<div class="choices">
			{#each q.choices as c, ci (ci)}
				{@const on = Array.isArray(picked) && (picked as number[]).includes(ci)}
				<label class="choice" class:on>
					<input
						type="checkbox"
						name="q:{q.id}"
						value={ci}
						checked={on}
						onchange={() => toggle(ci)}
					/>
					<span>{c}</span>
				</label>
			{/each}
		</div>
	{:else if q.type === 'order'}
		<p class="hint">
			{ready ? 'Put these in order with the arrows.' : 'Put these in order, first to last.'}
		</p>
		<ol class="order" role="list">
			{#each order as w, i (w)}
				<li class="oitem">
					<input type="hidden" name="q:{q.id}" value={w} />
					<span class="pos" aria-hidden="true">{i + 1}</span>
					<span class="w">{w}</span>
					{#if ready}
						<span class="mv">
							<button
								type="button"
								class="mvb"
								data-mv="{q.id}:up:{i}"
								aria-label="Move {w} up"
								disabled={i === 0}
								onclick={() => move(i, -1)}
							>
								<Icon name="arrow-up" size={18} stroke={2.2} />
							</button>
							<button
								type="button"
								class="mvb"
								data-mv="{q.id}:down:{i}"
								aria-label="Move {w} down"
								disabled={i === order.length - 1}
								onclick={() => move(i, 1)}
							>
								<Icon name="arrow-down" size={18} stroke={2.2} />
							</button>
						</span>
					{/if}
				</li>
			{/each}
		</ol>
		<p class="visually-hidden" role="status" aria-live="polite">{note}</p>
	{:else}
		<div class="choices">
			{#each q.choices as c, ci (ci)}
				<label class="choice" class:on={picked === ci}>
					<input
						type="radio"
						name="q:{q.id}"
						value={ci}
						checked={picked === ci}
						onchange={() => (answers[q.id] = ci)}
					/>
					<span>{c}</span>
				</label>
			{/each}
		</div>
	{/if}
</fieldset>

<style>
	.q {
		margin: 0;
		padding: var(--card-pad);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		min-width: 0;
	}
	.q.slide {
		animation: in var(--dur-2) var(--ease-out) both;
	}
	legend {
		display: contents;
	}
	.qn {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.qn:focus {
		outline: none;
	}
	.prompt {
		display: block;
		margin: var(--s-1) 0 var(--s-3);
		font-weight: var(--w-semi);
		font-size: var(--t-md);
	}
	.hint {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.choices,
	.order {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.choice {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			border-color var(--dur-1) var(--press);
	}
	.choice:hover {
		background: var(--sf2);
	}
	.choice.on {
		border-color: var(--acc);
		background: var(--accbg);
	}
	.choice input {
		margin-top: 0.2em;
		width: 1.1rem;
		height: 1.1rem;
		flex: none;
		accent-color: var(--acc);
	}
	.choice:has(input:focus-visible) {
		outline: 2px solid var(--acc);
		outline-offset: 2px;
	}
	.oitem {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: var(--s-1) var(--s-1) var(--s-1) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
	}
	.pos {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.w {
		flex: 1;
		min-width: 0;
	}
	.mv {
		display: inline-flex;
		flex: none;
	}
	.mvb {
		display: inline-grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.mvb:hover:not(:disabled) {
		background: var(--sf2);
	}
	.mvb:active:not(:disabled) {
		transform: scale(0.94);
	}
	.mvb:disabled {
		color: var(--ink2);
		opacity: 0.4;
		cursor: default;
	}
	.mvb:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 1px;
	}
	@keyframes in {
		from {
			opacity: 0;
			transform: translateX(8px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.q.slide {
			animation: none;
		}
		.mvb:active:not(:disabled) {
			transform: none;
		}
	}
</style>
