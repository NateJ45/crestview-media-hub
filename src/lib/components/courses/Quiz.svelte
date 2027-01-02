<script lang="ts">
	// The exam body. One question at a time through `QuestionStepper` (a strip of segments and a
	// counter on top), with Back and "Next question" / "Check my answers" in the page's one
	// docked `ActionBar`; without scripts every question shows on one page with a plain submit under
	// them. Until the script has run the first question already stands alone and the bar waits, so an
	// early press cannot send an exam with one answer. Three kinds of question (one, many, order) share QuestionField and QuestionResult
	// with the lesson checks. After submitting: the result card (a medal and the XP on a pass),
	// "What to look at" on a miss (the lessons behind the missed questions), then each question
	// with what was right and why, folded away on a pass, where the bar says what comes next. A miss is calm (neutral), never red. Nothing is marked or
	// shown before the submit. The page owns the form result; "Try again" asks it to clear (the
	// page data already carries a fresh draw by then).
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { ActionBar, Button, Card, ListRow, Ring } from '#lib/components/ui/index.js';
	import QuestionResult from '#lib/components/courses/QuestionResult.svelte';
	import QuestionStepper, { type StepperBar } from '#lib/components/courses/QuestionStepper.svelte';
	import XpEarned from '#lib/components/game/XpEarned.svelte';
	import type { Given, Marked, PublicQuestion } from '#lib/courses.js';
	import type { AfterPass } from '#lib/server/academy.js';

	const FORM = 'exam-form';

	let {
		quiz: q,
		drawId,
		base,
		marked,
		asked = null,
		message = '',
		xp = 0,
		look = [],
		next = null,
		onagain
	}: {
		quiz: { passMark: number; pool?: number; questions: PublicQuestion[] };
		/** The attempt this form marks; the server refuses one it has already marked. */
		drawId: string;
		base: string;
		marked: Marked | null;
		/** The questions the marked attempt asked (the page data may already hold a fresh draw). */
		asked?: PublicQuestion[] | null;
		message?: string;
		/** What this pass earned, shown inside the result card. */
		xp?: number;
		/** After a miss: the lessons behind the missed questions, in lesson order. */
		look?: { href: string; title: string; count: number }[];
		/** After a pass: the next step of their path, or the next course. */
		next?: AfterPass | null;
		onagain: () => void;
	} = $props();

	let answers = $state<Record<string, Given | undefined>>({});
	let busy = $state(false);
	const shown = $derived(asked ?? q.questions);
	// A course that draws from a bigger pool asks different questions on a new try.
	const draws = $derived((q.pool ?? q.questions.length) > q.questions.length);

	let ready = $state(false);
	let step = $state(0);
	let bar = $state<StepperBar>();
	onMount(() => (ready = true));
	/** The bar until the stepper has its own. */
	const waiting = $derived<StepperBar>({
		primary: {
			label: q.questions.length > 1 ? 'Next question' : 'Check my answers',
			disabled: true,
			disabledReason: q.questions[0]?.type === 'many' ? 'Pick at least one' : 'Pick an answer first'
		}
	});

	function again() {
		answers = {};
		step = 0;
		onagain();
		window.scrollTo({ top: 0 });
	}
</script>

{#if message}
	<p class="calm" role="status">{message}</p>
{/if}

{#if marked}
	<div class="result" class:has-look={!marked.passed}>
		<!-- The verdict: the score as a ring (ok on a pass, the calm sky on a miss: never red), the
		     words beside it, the medal and the XP only on a pass. Picks: Duolingo's lesson-complete
		     card, Headspace's calm summary, Khan Academy's "n of m right" result. -->
		<Card tone={marked.passed ? 'default' : 'tint'} level={2} label="Your result">
			<div class="verdict" role="status">
				<div class="ring">
					<Ring
						value={marked.right}
						max={marked.total}
						label="Questions right"
						unit="right"
						size={112}
						color={marked.passed ? 'var(--ok)' : 'var(--sky)'}
					/>
					{#if marked.passed}
						<span class="medal" aria-hidden="true"><Icon name="medal" size={22} /></span>
					{/if}
				</div>
				<div class="words">
					<h2 class="title">{marked.passed ? 'You passed' : 'Not quite yet'}</h2>
					<p class="figure">
						<strong>{marked.right} of {marked.total} right.</strong>
						{q.passMark}% passes. <span class="pct">You scored {marked.score}%.</span>
					</p>
					<p class="small">
						{marked.passed
							? 'Course finished. It is on your milestones now, and the leaders can see it.'
							: 'Have a look at the parts below and go again whenever you like.'}
					</p>
					{#if marked.passed && xp > 0}
						<XpEarned points={xp} note="for passing this exam" />
					{/if}
				</div>
			</div>
		</Card>

		{#if !marked.passed}
			<Card title="What to look at" level={2} pad="flush">
				<ul class="look" role="list">
					{#each look as l (l.href)}
						<ListRow
							title="Read again: {l.title}"
							meta={l.count === 1
								? 'One question came from here'
								: `${l.count} questions came from here`}
							href={l.href}
							sem="learning"
						/>
					{:else}
						<ListRow
							title="Back to the lessons"
							meta="Read any of them again, then come back"
							href={base}
							sem="learning"
						/>
					{/each}
				</ul>
			</Card>
		{/if}
	</div>

	<!-- Every answer on one card, a hairline between (never a card per question). -->
	{#snippet answered(results: Marked['results'])}
		<ol class="qs" role="list">
			{#each results as r, i (r.id)}
				{@const x = shown.find((s) => s.id === r.id)}
				{#if x}
					<li><QuestionResult q={x} {r} label="Question {i + 1}" /></li>
				{/if}
			{/each}
		</ol>
	{/snippet}
	{#if marked.passed}
		<Card pad="flush" label="Your answers">
			<details class="answers">
				<summary>
					<span>Your answers</span>
					<span class="count">{marked.right} of {marked.total} right</span>
				</summary>
				{@render answered(marked.results)}
			</details>
		</Card>
	{:else}
		<Card title="Your answers" level={2}>{@render answered(marked.results)}</Card>
	{/if}

	{#if marked.passed}
		<ActionBar
			primary={next
				? { label: next.go, href: next.href }
				: { label: 'Back to the Academy', href: '/my/learn' }}
			secondary={next ? { label: 'Back to the course', href: base } : undefined}
			note={next?.line}
			label="After the exam"
		/>
	{:else}
		<ActionBar
			primary={{ label: 'Try again', onclick: again }}
			note={draws ? 'A new try asks different questions. No wait, no limit.' : 'No wait, no limit.'}
			label="After the exam"
		/>
	{/if}
{:else if q.questions.length === 0}
	<Card title="No exam yet" level={2}>
		<p class="small">This course has no questions yet. Ticking the lessons is enough for now.</p>
	</Card>
{:else}
	<!-- A moment (a level, a badge) waits until the answers are marked: `data-hold-moments`. -->
	<form
		id={FORM}
		method="POST"
		data-hold-moments
		use:busyEnhance={{
			busy: (b) => (busy = b),
			reset: false,
			// A refused try (the draw was used or changed) leaves the form up: reload for a fresh one.
			after: (r) => {
				if (r.type === 'failure') {
					answers = {};
					step = 0;
					void invalidateAll();
				}
			}
		}}
		class="stack"
	>
		<input type="hidden" name="draw" value={drawId} />
		<QuestionStepper
			questions={q.questions}
			bind:answers
			bind:step
			bind:bar
			stepped={ready}
			early="all"
			sticky
			submit={{ label: 'Check my answers', form: FORM, busy, busyLabel: 'Checking' }}
		/>
		<noscript><Button type="submit" size="lg">Check my answers</Button></noscript>
	</form>
	<div class="dock">
		<ActionBar
			primary={(ready && bar ? bar : waiting).primary}
			back={bar?.back}
			note={bar?.note}
			label="Exam"
		/>
	</div>
{/if}

<style>
	/* No box of its own, so the bar still docks to the page. Without script it has nothing to do. */
	.dock {
		display: contents;
	}
	@media (scripting: none) {
		.dock {
			display: none;
		}
	}
	.result {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.verdict {
		display: grid;
		justify-items: center;
		gap: var(--s-4);
		text-align: center;
	}
	.ring {
		position: relative;
		flex: none;
	}
	.words {
		display: grid;
		gap: var(--s-2);
		justify-items: center;
		min-width: 0;
	}
	.title {
		margin: 0;
		font-size: var(--t-xl);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	@media (min-width: 480px) {
		.verdict {
			grid-template-columns: auto minmax(0, 1fr);
			justify-items: start;
			align-items: center;
			gap: var(--s-6);
			text-align: left;
		}
		.words {
			justify-items: start;
		}
	}
	/* The medal sits on the ring's edge on a pass. */
	.medal {
		position: absolute;
		right: calc(var(--s-1) * -1);
		bottom: calc(var(--s-1) * -1);
		display: inline-grid;
		place-items: center;
		width: var(--btn-h-sm);
		height: var(--btn-h-sm);
		border-radius: var(--r-pill);
		background: var(--ok);
		color: var(--sf);
		box-shadow: var(--ring-gap);
		animation: pop var(--dur-count) var(--ease-out) both;
	}
	@keyframes pop {
		0% {
			transform: scale(0.5);
			opacity: 0;
		}
		70% {
			transform: scale(1.1);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.medal {
			animation: none;
		}
		.answers summary::after {
			transition: none;
		}
	}
	.calm {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
	}
	.figure {
		margin: 0;
		min-width: 0;
		font-size: var(--t-md);
		font-variant-numeric: tabular-nums;
	}
	.figure strong {
		font-weight: var(--w-bold);
	}
	.pct {
		color: var(--ink2);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	.small {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.answers > :global(.qs) {
		padding: var(--s-4) var(--card-pad) var(--card-pad);
		border-top: 1px solid var(--ln);
	}
	.answers summary {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: 0 var(--card-pad);
		font-weight: var(--w-bold);
		cursor: pointer;
		list-style: none;
	}
	.answers summary::-webkit-details-marker {
		display: none;
	}
	.answers summary::after {
		content: '';
		flex: none;
		width: 8px;
		height: 8px;
		border-right: 2px solid var(--ink2);
		border-bottom: 2px solid var(--ink2);
		transform: rotate(45deg);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.answers[open] summary::after {
		transform: rotate(-135deg);
	}
	.answers summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
		border-radius: var(--r-lg);
	}
	.count {
		margin-left: auto;
		color: var(--ink2);
		font-weight: var(--w-medium);
		font-variant-numeric: tabular-nums;
	}
	.look,
	.qs {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.qs li + li {
		margin-top: var(--s-5);
		padding-top: var(--s-5);
		border-top: 1px solid var(--ln);
	}
</style>
