<script lang="ts">
	// "Check what you learned": the short check at the foot of a lesson. From 1024px (and with
	// no script) all its questions sit on one card with one button. On a phone it is the same
	// one-question stepper as the exam (`QuestionStepper`), and while the card is on screen its
	// Back, "Next question" and "Check my answers" take the page's docked bar (`bar`, handed up
	// to the lesson page: one `ActionBar` a page). A pass ticks the lesson: a calm line and the
	// whys; the way on is the page's one "Next lesson" button, never a second one here. A miss
	// keeps every answer, shows the right ones (collapsed rows on a phone, with their why) and
	// leaves only the others to change, each with a quiet "Read that part again". No fail
	// screen, nothing red, no counters, no waiting. Nothing about a try is stored, and every
	// answer still goes to the server in one submit.
	import { onMount, untrack } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Card, StatusChip } from '#lib/components/ui/index.js';
	import QuestionResult from '#lib/components/courses/QuestionResult.svelte';
	import QuestionStepper, { type StepperBar } from '#lib/components/courses/QuestionStepper.svelte';
	import type { Given, Marked, PublicQuestion } from '#lib/courses.js';

	const FORM = 'check-form';

	let {
		check,
		marked,
		done = false,
		message = '',
		note,
		again = '#lesson-body',
		bar = $bindable(null)
	}: {
		check: { questions: PublicQuestion[] };
		marked: Marked | null;
		/** The lesson was ticked before (by an earlier pass). */
		done?: boolean;
		message?: string;
		/** The docked bar's line while answering ("Lesson 2 of 5"). */
		note?: string;
		/** Where "Read that part again" goes: the top of the lesson's text. */
		again?: string;
		/** Out: the stepper's buttons while the check is on a phone's screen, else null. */
		bar?: StepperBar | null;
	} = $props();

	/** What the person gave, as the field state wants it (blank answers stay unset). */
	function given(m: Marked | null): Record<string, Given | undefined> {
		const out: Record<string, Given | undefined> = {};
		for (const r of m?.results ?? []) if (r.chosen !== null) out[r.id] = r.chosen;
		return out;
	}

	let answers = $state<Record<string, Given | undefined>>(untrack(() => given(marked)));
	let busy = $state(false);
	let step = $state(0);
	// A miss: every answer stays where it was, so the person changes only the others.
	$effect(() => {
		if (marked && !marked.passed) {
			answers = given(marked);
			step = 0;
		}
	});

	const result = (id: string) => marked?.results.find((r) => r.id === id);
	const passed = $derived(marked?.passed === true);
	const missed = $derived(marked !== null && !marked.passed);
	const total = $derived(check.questions.length);
	const numberOf = (x: PublicQuestion) => check.questions.findIndex((q) => q.id === x.id) + 1;
	const right = $derived(missed ? check.questions.filter((x) => result(x.id)?.right) : []);
	const todo = $derived(
		missed ? check.questions.filter((x) => !result(x.id)?.right) : check.questions
	);
	const hidden = (id: string) => {
		const g = result(id)?.chosen;
		return g === null || g === undefined ? [] : Array.isArray(g) ? g : [g];
	};
	const soFar = $derived(
		missed && marked
			? marked.right === 0
				? 'None right yet. Change your answers and check again.'
				: `${marked.right} of ${marked.total} right so far. Change the other${
						todo.length === 1 ? ' one' : 's'
					} and check again.`
			: ''
	);

	// One question at a time only on a phone. Until the script runs, CSS does it (`early`).
	let narrow = $state(false);
	let woke = $state(false);
	let onscreen = $state(false);
	let el = $state<HTMLDivElement>();
	onMount(() => {
		const mq = window.matchMedia('(max-width: 1023.98px)');
		const set = () => (narrow = mq.matches);
		set();
		woke = true;
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});
	$effect(() => {
		const node = el;
		if (!node) return;
		// "On screen" once a fair part of the card is above the docked bar.
		const io = new IntersectionObserver(([e]) => (onscreen = e.isIntersecting), {
			rootMargin: '0px 0px -30% 0px'
		});
		io.observe(node);
		return () => io.disconnect();
	});
	const stepped = $derived(narrow && !passed);
	let own = $state<StepperBar>();
	$effect(() => {
		bar = stepped && onscreen && own ? own : null;
	});
</script>

<!-- A moment (a level, a badge) waits while the questions are in front of the person. -->
<div
	bind:this={el}
	id="lesson-check"
	class="check"
	tabindex="-1"
	data-hold-moments={onscreen && !passed ? '' : undefined}
>
	<Card title="Check what you learned" level={2}>
		<div class="stack">
			{#if message}<p class="calm" role="status">{message}</p>{/if}

			{#if passed}
				<p class="win" role="status">
					<span class="tick" aria-hidden="true"><Icon name="check" size={20} stroke={2.5} /></span>
					<span>All {total === 1 ? 'one' : total} right. This lesson is done.</span>
				</p>
				<ol class="qs" role="list">
					{#each check.questions as x, i (x.id)}
						<li><QuestionResult q={x} r={result(x.id)} label="Question {i + 1}" /></li>
					{/each}
				</ol>
			{:else}
				{#if missed}
					<p class="small" role="status">{soFar}</p>
				{:else if done}
					<p class="small">You have done this check. You can answer it again any time.</p>
				{:else}
					<p class="small">
						{total === 1 ? 'One question' : `${total} questions`}, then this lesson is done.
					</p>
				{/if}

				<form
					id={FORM}
					method="POST"
					action="?/check"
					use:busyEnhance={{ busy: (b) => (busy = b), reset: false }}
					class="stack"
				>
					{#if right.length}
						<ul class="qs" role="list">
							{#each right as x (x.id)}
								{@const r = result(x.id)}
								<li>
									{#if stepped}
										<details class="locked fold">
											<summary>
												<span>Question {numberOf(x)}</span>
												<StatusChip state="state-done" label="Right" />
											</summary>
											<div class="in">
												<QuestionResult q={x} {r} label="Question {numberOf(x)}" />
											</div>
										</details>
									{:else}
										<div class="locked">
											<QuestionResult q={x} {r} label="Question {numberOf(x)}" />
										</div>
									{/if}
									{#each hidden(x.id) as v, k (k)}
										<input type="hidden" name="q:{x.id}" value={v} />
									{/each}
								</li>
							{/each}
						</ul>
					{/if}
					<QuestionStepper
						questions={todo}
						bind:answers
						bind:step
						bind:bar={own}
						{stepped}
						early={woke ? undefined : 'phone'}
						flat
						note={missed ? soFar : note}
						labelFor={(x) =>
							missed
								? `Question ${numberOf(x)}. Not this time, have another go.`
								: `Question ${numberOf(x)} of ${total}`}
						submit={{
							label: missed ? 'Check again' : 'Check my answers',
							form: FORM,
							busy,
							busyLabel: 'Checking'
						}}
					>
						{#snippet after()}
							{#if missed}
								<p class="again"><a href={again}>Read that part again</a></p>
							{/if}
						{/snippet}
					</QuestionStepper>
					{#if !stepped}
						<div class="row" class:early={!woke}>
							<Button type="submit" size="lg" {busy}>
								{missed ? 'Check again' : 'Check my answers'}
							</Button>
						</div>
					{/if}
				</form>
			{/if}
		</div>
	</Card>
</div>

<style>
	.check {
		min-width: 0;
		/* "Go to the check" lands with the card clear of the sticky reading line. */
		scroll-margin-top: calc(var(--rail-top) + var(--s-12));
	}
	/* "Read that part again" lands with the top of the lesson's text clear of the rail. */
	:global(#lesson-body) {
		scroll-margin-top: calc(var(--rail-top) + var(--s-4));
	}
	.check:focus {
		outline: none;
	}
	.qs {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-4);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	/* A phone's button is in the docked bar, from the first paint. */
	@media (max-width: 1023.98px) and (scripting: enabled) {
		.row.early {
			display: none;
		}
	}
	.small {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.calm {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.win {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		font-weight: var(--w-semi);
	}
	.tick {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--btn-h-sm);
		height: var(--btn-h-sm);
		border-radius: var(--r-pill);
		background: var(--ok);
		color: var(--sf);
		animation: pop var(--dur-3) var(--ease-out) both;
	}
	/* A right one stays put on a quiet panel (never a card inside the card). */
	.locked {
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	/* A right one, put away: its number and "Right"; opening it shows the why. */
	.fold {
		padding: 0;
	}
	.fold summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-lg);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.fold summary:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 1px;
	}
	.fold .in {
		padding: 0 var(--s-3) var(--s-3);
	}
	.again {
		margin: 0;
	}
	.again a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	@keyframes pop {
		0% {
			transform: scale(0.6);
			opacity: 0;
		}
		70% {
			transform: scale(1.08);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tick {
			animation: none;
		}
	}
</style>
