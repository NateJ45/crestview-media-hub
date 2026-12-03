<script lang="ts">
	// The exam body. One question at a time through `QuestionStepper` (a strip of segments and a
	// counter on top), with Back and "Next question" / "Check my answers" in the page's one
	// docked `ActionBar`; without scripts every question shows on one page and the bar is the
	// submit. Three kinds of question (one, many, order) share QuestionField and QuestionResult
	// with the lesson checks. After submitting: the result card (a medal and the XP on a pass),
	// "What to look at" on a miss (the lessons behind the missed questions), then each question
	// with what was right and why. A miss is calm (neutral), never red. Nothing is marked or
	// shown before the submit. The page owns the form result; "Try again" asks it to clear (the
	// page data already carries a fresh draw by then).
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { ActionBar, Card, ListRow } from '#lib/components/ui/index.js';
	import QuestionResult from '#lib/components/courses/QuestionResult.svelte';
	import QuestionStepper, { type StepperBar } from '#lib/components/courses/QuestionStepper.svelte';
	import XpEarned from '#lib/components/game/XpEarned.svelte';
	import type { Given, Marked, PublicQuestion } from '#lib/courses.js';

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
		<Card
			tone={marked.passed ? 'default' : 'tint'}
			level={2}
			title={marked.passed ? 'You passed' : 'Not quite yet'}
		>
			<div class="stack" role="status">
				<p class="score">
					{#if marked.passed}
						<span class="medal" aria-hidden="true"><Icon name="medal" size={30} /></span>
					{/if}
					<span class="figure">
						<strong>{marked.right} of {marked.total} right.</strong>
						{q.passMark}% passes.
						<span class="pct">{marked.score}%</span>
					</span>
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
		</Card>

		{#if !marked.passed}
			<Card title="What to look at" level={2} pad="flush">
				<ul class="look" role="list">
					{#each look as l (l.href)}
						<li>
							<ListRow
								title="Read again: {l.title}"
								meta={l.count === 1
									? 'One question came from here'
									: `${l.count} questions came from here`}
								href={l.href}
								sem="learning"
							/>
						</li>
					{:else}
						<li>
							<ListRow
								title="Back to the lessons"
								meta="Read any of them again, then come back"
								href={base}
								sem="learning"
							/>
						</li>
					{/each}
				</ul>
			</Card>
		{/if}
	</div>

	<h2 class="sub">Your answers</h2>
	<ol class="qs" role="list">
		{#each marked.results as r, i (r.id)}
			{@const x = shown.find((s) => s.id === r.id)}
			{#if x}
				<li>
					<Card level={3}>
						<QuestionResult q={x} {r} label="Question {i + 1}" />
					</Card>
				</li>
			{/if}
		{/each}
	</ol>

	{#if marked.passed}
		<ActionBar
			primary={{ label: 'Back to the course', href: base }}
			secondary={{ label: 'All courses', href: '/my/learn/library?kind=course' }}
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
	<Card title="No quiz yet" level={2}>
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
			sticky
			submit={{ label: 'Check my answers', form: FORM, busy, busyLabel: 'Checking' }}
		/>
	</form>
	<ActionBar
		primary={bar?.primary ?? { label: 'Check my answers', type: 'submit', form: FORM, busy }}
		back={bar?.back}
		note={bar?.note}
		label="Exam"
	/>
{/if}

<style>
	.result {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.medal {
		display: inline-grid;
		place-items: center;
		width: var(--btn-h-xl);
		height: var(--btn-h-xl);
		flex: none;
		border-radius: var(--r-pill);
		background: var(--ok);
		color: var(--sf);
		align-self: center;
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
	}
	.calm {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
	}
	.score {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.figure {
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
	.sub {
		margin: var(--s-2) 0 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	.look,
	.qs {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.qs {
		display: grid;
		gap: var(--gutter);
	}
</style>
