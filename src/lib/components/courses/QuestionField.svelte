<script lang="ts">
	// One question as a form field, shared by the final exam and the lesson checks.
	// one: radios. many: checkboxes ("Choose all that apply"). order: the choices in a list with
	// Move up and Move down buttons (no drag needed, WCAG 2.5.7); the current order always rides
	// along as hidden inputs, so the form works without scripts too (the buttons need them, so they
	// wait, in their place, until the page has woken). The choices are bound (`bind:group`), so an
	// answer picked before that is kept.
	// `answers` holds what the person has given, by question id: an index, a list of indexes, or
	// the choice words in the current order. An order question always has an order to send; the
	// stepper counts it once a row is moved or the person moves on. Under the prompt sits the rule for its kind, in words: nothing
	// for one, the exact-set rule for many, how the arrows and numbers work for order. "Put them
	// back" returns an order question to the order it was shown in.
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { Given, PublicQuestion } from '#lib/courses.js';

	let {
		q,
		answers = $bindable(),
		label,
		focusId,
		slide = false,
		flat = false,
		big = false
	}: {
		q: PublicQuestion;
		answers: Record<string, Given | undefined>;
		/** "Question 2 of 8": the small line above the prompt. */
		label: string;
		/** id of the label line, so a stepper can move focus to the question. */
		focusId?: string;
		/** The one-at-a-time stepper slides this question in. */
		slide?: boolean;
		/** Inside a card already (a wide lesson check): no frame of its own, a hairline between. */
		flat?: boolean;
		/** The one question on screen (the exam): a larger prompt. 'phone': only there, by CSS. */
		big?: boolean | 'phone';
	} = $props();
	/** The letter on a choice (A, B, C...): a key for the eye, never part of the answer. */
	const key = (ci: number) => String.fromCharCode(65 + ci);

	let ready = $state(false);
	onMount(() => (ready = true));

	const picked = $derived(answers[q.id]);
	const order = $derived(q.type === 'order' ? ((picked as string[] | undefined) ?? q.choices) : []);
	let note = $state('');
	const moved = $derived(q.type === 'order' && order.some((w, i) => w !== q.choices[i]));

	function putBack() {
		answers[q.id] = [...q.choices];
		note = 'Back in the order they were shown.';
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

<fieldset
	class="q"
	class:slide={slide && ready}
	class:flat
	class:big={big === true}
	class:big-phone={big === 'phone'}
>
	<legend>
		<span class="qn" id={focusId} tabindex="-1">{label}</span>
		<span class="prompt">{q.prompt}</span>
	</legend>
	{#if q.type === 'many'}
		<p class="hint">Choose all that apply. Only the exact set counts as right.</p>
		<div class="choices">
			{#each q.choices as c, ci (ci)}
				{@const on = Array.isArray(picked) && (picked as number[]).includes(ci)}
				<label class="choice" class:on>
					<input
						class="visually-hidden"
						type="checkbox"
						name="q:{q.id}"
						value={ci}
						bind:group={answers[q.id]}
					/>
					<span class="box" aria-hidden="true">
						{#if on}<Icon name="check" size={16} stroke={3} />{/if}
					</span>
					<span class="cw">{c}</span>
				</label>
			{/each}
		</div>
	{:else if q.type === 'order'}
		<p class="hint">
			<span class="script">Use the arrows to move a row. The numbers show your order.</span>
			<span class="no-script">Put these in order, first to last.</span>
		</p>
		<ol class="order" role="list">
			{#each order as w, i (w)}
				<li class="oitem">
					<input type="hidden" name="q:{q.id}" value={w} />
					<span class="pos" aria-hidden="true">{i + 1}</span>
					<span class="w">{w}</span>
					<span class="mv script">
						<button
							type="button"
							class="mvb"
							data-mv="{q.id}:up:{i}"
							aria-label="Move {w} up"
							disabled={!ready || i === 0}
							onclick={() => move(i, -1)}
						>
							<Icon name="arrow-up" size={18} stroke={2.2} />
						</button>
						<button
							type="button"
							class="mvb"
							data-mv="{q.id}:down:{i}"
							aria-label="Move {w} down"
							disabled={!ready || i === order.length - 1}
							onclick={() => move(i, 1)}
						>
							<Icon name="arrow-down" size={18} stroke={2.2} />
						</button>
					</span>
				</li>
			{/each}
		</ol>
		<p class="back script">
			<button type="button" class="putback" disabled={!moved} onclick={putBack}>
				Put them back
			</button>
		</p>
		<p class="visually-hidden" role="status" aria-live="polite">{note}</p>
	{:else}
		<div class="choices">
			{#each q.choices as c, ci (ci)}
				<label class="choice" class:on={picked === ci}>
					<input
						class="visually-hidden"
						type="radio"
						name="q:{q.id}"
						value={ci}
						bind:group={answers[q.id]}
					/>
					<span class="key" aria-hidden="true">{key(ci)}</span>
					<span class="cw">{c}</span>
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
	/* Inside the lesson check's card: no frame, a hairline between questions. */
	.q.flat {
		padding: 0;
		border: 0;
		border-radius: 0;
		background: none;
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
		font-size: var(--t-lg);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
		overflow-wrap: anywhere;
	}
	.big .prompt {
		margin-bottom: var(--s-5);
		font-size: var(--t-xl);
	}
	@media (max-width: 1023.98px) and (scripting: enabled) {
		.big-phone .prompt {
			margin-bottom: var(--s-5);
			font-size: var(--t-xl);
		}
	}
	.hint {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.no-script {
		display: none;
	}
	@media (scripting: none) {
		.script {
			display: none !important;
		}
		.no-script {
			display: inline;
		}
	}
	.choices,
	.order {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* A choice: a letter key (pick one) or a box (choose all), the words, the whole row the
	   target. Picked: the accent edge, the tint and the key filled, so it never rests on colour
	   alone (the filled key and the tick change shape too). */
	.choice {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-lg);
		background: var(--sf);
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			border-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.choice:hover {
		border-color: var(--ink2);
		background: var(--sf2);
	}
	.choice:active {
		transform: scale(0.99);
	}
	.choice.on {
		border-color: var(--acc);
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	.cw {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.key,
	.box {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--s-8);
		height: var(--s-8);
		border: 1px solid var(--ln2);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press),
			border-color var(--dur-1) var(--press);
	}
	.key {
		border-radius: var(--r-sm);
	}
	.box {
		border-radius: var(--r-xs);
		background: var(--sf);
	}
	.on .key,
	.on .box {
		border-color: var(--acc);
		background: var(--acc);
		color: var(--sf);
	}
	.choice:has(input:focus-visible) {
		outline: 2px solid var(--acc);
		outline-offset: 2px;
	}
	.oitem {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-1) var(--s-1) var(--s-1) var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-lg);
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
	.back {
		margin: var(--s-1) 0 0;
	}
	.putback {
		min-height: var(--tap);
		padding: 0 var(--s-2);
		margin-left: calc(var(--s-2) * -1);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.putback:hover:not(:disabled) {
		background: var(--sf2);
	}
	.putback:disabled {
		color: var(--ink2);
		cursor: default;
	}
	.putback:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 1px;
	}
	/* Under reduced motion the next question fades in; it never slides. */
	@keyframes in-fade {
		from {
			opacity: 0;
		}
	}
	@keyframes in {
		from {
			opacity: 0;
			transform: translateX(8px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.q.slide {
			animation: in-fade var(--dur-2) var(--ease-out) both;
		}
		.mvb:active:not(:disabled),
		.choice:active {
			transform: none;
		}
	}
</style>
