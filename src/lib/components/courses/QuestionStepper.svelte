<script lang="ts">
	// One question at a time, shared by the final exam and (on a phone) a lesson's check
	// (DESIGN.md "Courses", "One question at a time"). A strip of segments on top (44px targets,
	// answered ones filled, the current one ringed), a counter line ("Question 3 of 10" and
	// "3 answered"), then ONE `QuestionField`. It only presents: every answer still goes to the
	// server in one submit and nothing is marked or revealed before that.
	// The buttons are not drawn here. `bar` is what the page's one `ActionBar` should show: Back,
	// then "Next question" or the submit, with the reason while the current question has no
	// answer. With `stepped` false (no script, or a lesson check on a wide screen) every question
	// shows and `bar` is the plain submit. `early` is for the moment before the script has run: CSS
	// already shows the first question alone, so a page that will step never draws them all first.
	import { tick, type Snippet } from 'svelte';
	import QuestionField from '#lib/components/courses/QuestionField.svelte';
	import type { Action } from '#lib/components/ui/action.js';
	import type { Given, PublicQuestion } from '#lib/courses.js';

	export interface StepperBar {
		primary: Action;
		back?: Action;
		note?: string;
	}

	let {
		questions,
		answers = $bindable(),
		step = $bindable(0),
		stepped,
		early,
		submit,
		note,
		labelFor,
		sticky = false,
		bar = $bindable(),
		after,
		flat = false
	}: {
		/** The questions to step through (a check after a miss passes only the not-right ones). */
		questions: PublicQuestion[];
		answers: Record<string, Given | undefined>;
		step?: number;
		/** One at a time. False: every question on the page (no script, or a wide lesson check). */
		stepped: boolean;
		/** Until the script has run: where it is going to step, at every width or on a phone. */
		early?: 'all' | 'phone';
		/** The last step's button: it submits `form` (the id of the form these fields sit in). */
		submit: { label: string; form: string; busy?: boolean; busyLabel?: string };
		/** The bar's line when there is no reason to give ("Lesson 2 of 5"). */
		note?: string;
		/** The small line above a prompt. Default "Question n of N". */
		labelFor?: (q: PublicQuestion, i: number) => string;
		/** The strip and counter follow the reader down the page (the exam). */
		sticky?: boolean;
		/** Out: what the page's `ActionBar` shows. */
		bar?: StepperBar;
		/** Under a question (a lesson check's "Read that part again"). */
		after?: Snippet<[PublicQuestion]>;
		/** Every question on one card (a wide lesson check): no frame per question, hairlines between. */
		flat?: boolean;
	} = $props();

	// Order questions the person has moved on from: the order shown is then their answer.
	let passed = $state<string[]>([]);
	const isAnswered = (x: PublicQuestion) => {
		const a = answers[x.id];
		// An order question counts once a row is moved, or once it has been left as it is.
		if (x.type === 'order') return a !== undefined || passed.includes(x.id);
		if (x.type === 'many') return Array.isArray(a) && a.length > 0;
		return a !== undefined;
	};
	const total = $derived(questions.length);
	const soon = $derived(stepped ? undefined : early);
	const at = $derived(Math.max(0, Math.min(total - 1, step)));
	const current = $derived(questions[at]);
	const last = $derived(at === total - 1);
	const answered = $derived(questions.filter(isAnswered).length);
	const label = (x: PublicQuestion, i: number) =>
		labelFor ? labelFor(x, i) : `Question ${i + 1} of ${total}`;

	async function go(to: number) {
		if (current?.type === 'order' && !passed.includes(current.id)) passed.push(current.id);
		step = Math.max(0, Math.min(total - 1, to));
		await tick();
		// The keyboard and the screen reader land on the question's own label.
		document.getElementById('qn-' + questions[step].id)?.focus();
	}

	$effect(() => {
		const send: Action = {
			label: submit.label,
			type: 'submit',
			form: submit.form,
			busy: submit.busy,
			busyLabel: submit.busyLabel
		};
		if (!stepped || !current) {
			bar = { primary: send, note };
			return;
		}
		// There is always an order to send, so it never holds the button.
		const open = current.type === 'order' || isAnswered(current);
		const wait = open
			? {}
			: {
					disabled: true,
					disabledReason: current.type === 'many' ? 'Pick at least one' : 'Pick an answer first'
				};
		bar = {
			back: at > 0 ? { label: 'Back', onclick: () => void go(at - 1) } : undefined,
			primary: last
				? { ...send, ...wait }
				: { label: 'Next question', onclick: () => void go(at + 1), ...wait },
			note
		};
	});
</script>

{#if (stepped || soon) && total > 1}
	<div class="band" class:sticky class:soon={!!soon} class:phone={soon === 'phone'}>
		<ol class="strip" role="list" aria-label="Questions">
			{#each questions as x, i (x.id)}
				<li>
					<button
						type="button"
						class="seg"
						class:done={isAnswered(x)}
						class:here={i === at}
						aria-current={i === at ? 'step' : undefined}
						onclick={() => go(i)}
					>
						<span class="visually-hidden">
							Question {i + 1}{isAnswered(x) ? ', answered' : ''}
						</span>
					</button>
				</li>
			{/each}
		</ol>
		<p class="count">
			<span aria-live="polite">{answered} of {total} answered</span>
		</p>
	</div>
{/if}
<ol class="qs" class:flat={flat && !stepped} role="list">
	{#each questions as x, i (x.id)}
		<li hidden={stepped && i !== at} class:later={!!soon && i > 0} class:phone={soon === 'phone'}>
			<QuestionField
				q={x}
				bind:answers
				label={label(x, i)}
				focusId="qn-{x.id}"
				slide={stepped}
				{flat}
				big={stepped || soon === 'all' || soon}
			/>
			{#if after}{@render after(x)}{/if}
		</li>
	{/each}
</ol>

<style>
	.band {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	/* Follows the reader: a solid band, so the question scrolls under it cleanly. */
	.band.sticky {
		position: sticky;
		top: var(--rail-top);
		z-index: var(--z-sticky);
		padding-block: var(--s-1);
		background: var(--bg);
	}
	.strip {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		gap: var(--s-1);
	}
	.strip li {
		flex: 1;
		min-width: 0;
	}
	.seg {
		display: block;
		width: 100%;
		height: var(--tap);
		padding: 0;
		font: inherit; /* a bare button falls back to the system font */
		border: 0;
		border-radius: var(--r-hair);
		background: none;
		cursor: pointer;
		position: relative;
	}
	.seg::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: var(--s-2);
		margin-top: calc(var(--s-1) * -1);
		border-radius: var(--r-hair);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.seg.done::before {
		background: var(--acc);
		box-shadow: none;
	}
	.seg.here::before {
		height: var(--s-3);
		margin-top: calc(var(--s-1h) * -1);
		box-shadow: var(--ring-acc);
	}
	.seg.here.done::before {
		box-shadow: var(--ring-gap), var(--ring-acc);
	}
	.seg:focus-visible {
		outline: 2px solid var(--acc); /* raw-ok: the hub's focus ring width */
		outline-offset: calc(var(--s-h) * -1);
	}
	.count {
		margin: 0;
		display: flex;
		justify-content: flex-end;
		gap: var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.qs {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.qs li {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	/* One card, every question: a hairline and room between, no frame per question. */
	.qs.flat {
		gap: 0;
	}
	.qs.flat li + li {
		margin-top: var(--s-5);
		padding-top: var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.qs li[hidden] {
		display: none;
	}
	/* Before the script has run. With no script at all, every question stays and there is no strip. */
	.band.soon {
		display: none;
	}
	@media (scripting: enabled) {
		.band.soon:not(.phone) {
			display: grid;
		}
		.qs li.later:not(.phone) {
			display: none;
		}
	}
	@media (max-width: 1023.98px) and (scripting: enabled) {
		.band.soon.phone {
			display: grid;
		}
		.qs li.later.phone {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.seg::before {
			transition: none;
		}
	}
</style>
