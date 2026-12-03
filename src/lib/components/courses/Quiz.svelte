<script lang="ts">
	// The exam body. One question at a time (a strip of segments on top, Back and Next at the
	// bottom, "Check my answers" on the last), like a lesson app; without scripts every question
	// shows on one page. Three kinds of question (one, many, order) share QuestionField and
	// QuestionResult with the lesson checks. After submitting: the score in words, a medal on a
	// pass, then each question with what was right and why. A miss is calm (neutral), never red.
	// The page owns the form result; "Try again" asks it to clear (the page data already carries
	// a fresh draw by then).
	import { onMount, tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Card } from '#lib/components/ui/index.js';
	import QuestionField from '#lib/components/courses/QuestionField.svelte';
	import QuestionResult from '#lib/components/courses/QuestionResult.svelte';
	import type { Given, Marked, PublicQuestion } from '#lib/courses.js';

	let {
		quiz: q,
		drawId,
		base,
		marked,
		asked = null,
		message = '',
		onagain
	}: {
		quiz: { passMark: number; questions: PublicQuestion[] };
		/** The attempt this form marks; the server refuses one it has already marked. */
		drawId: string;
		base: string;
		marked: Marked | null;
		/** The questions the marked attempt asked (the page data may already hold a fresh draw). */
		asked?: PublicQuestion[] | null;
		message?: string;
		onagain: () => void;
	} = $props();

	let answers = $state<Record<string, Given | undefined>>({});
	let busy = $state(false);
	const isAnswered = (x: PublicQuestion) => {
		const a = answers[x.id];
		if (x.type === 'order') return true;
		if (x.type === 'many') return Array.isArray(a) && a.length > 0;
		return a !== undefined;
	};
	const answered = $derived(q.questions.filter(isAnswered).length);
	const result = (id: string) => marked?.results.find((r) => r.id === id);
	const shown = $derived(asked ?? q.questions);

	let ready = $state(false);
	let step = $state(0);
	onMount(() => (ready = true));
	const last = $derived(step === q.questions.length - 1);
	const current = $derived(q.questions[Math.min(step, q.questions.length - 1)]);

	async function go(to: number) {
		step = Math.max(0, Math.min(q.questions.length - 1, to));
		await tick();
		document.getElementById('qn-' + q.questions[step].id)?.focus();
	}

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
				<span class="big">{marked.score}%</span>
				<span>{marked.right} of {marked.total} right. {q.passMark}% passes.</span>
			</p>
			<p class="small">
				{marked.passed
					? 'Course finished. It is on your milestones now, and the leaders can see it.'
					: 'Read the answers below, have another look at the lessons if you like, and go again. A new try may ask different questions.'}
			</p>
			<div class="row">
				{#if marked.passed}
					<Button href="/my/learn/library?kind=course" iconEnd="arrow-right">
						Back to courses
					</Button>
				{:else}
					<Button onclick={again}>Try again</Button>
					<Button href={base} variant="secondary">Back to the lessons</Button>
				{/if}
			</div>
		</div>
	</Card>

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
{:else if q.questions.length === 0}
	<Card title="No quiz yet" level={2}>
		<p class="small">This course has no questions yet. Ticking the lessons is enough for now.</p>
	</Card>
{:else}
	<form
		method="POST"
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
		{#if ready}
			<ol class="strip" role="list" aria-label="Questions">
				{#each q.questions as x, i (x.id)}
					<li>
						<button
							type="button"
							class="seg"
							class:done={isAnswered(x)}
							class:here={i === step}
							aria-current={i === step ? 'step' : undefined}
							onclick={() => go(i)}
						>
							<span class="visually-hidden">
								Question {i + 1}{isAnswered(x) ? ', answered' : ''}
							</span>
						</button>
					</li>
				{/each}
			</ol>
		{/if}
		<ol class="qs" role="list">
			{#each q.questions as x, i (x.id)}
				<li hidden={ready && i !== step}>
					<QuestionField
						q={x}
						bind:answers
						label="Question {i + 1} of {q.questions.length}"
						focusId="qn-{x.id}"
						slide={ready}
					/>
				</li>
			{/each}
		</ol>
		<div class="submit">
			<p class="small" aria-live="polite">
				{answered} of {q.questions.length} answered
			</p>
			{#if ready}
				<div class="nav">
					{#if step > 0}
						<Button type="button" variant="quiet" onclick={() => go(step - 1)}>Back</Button>
					{/if}
					<!-- The one lead button waits for an answer; the strip above can still jump about. -->
					{#if last}
						<Button type="submit" size="lg" {busy} disabled={!isAnswered(current)}>
							Check my answers
						</Button>
					{:else}
						<Button
							type="button"
							size="lg"
							iconEnd="arrow-right"
							disabled={!isAnswered(current)}
							onclick={() => go(step + 1)}
						>
							Next question
						</Button>
					{/if}
				</div>
			{:else}
				<Button type="submit" size="lg" {busy}>Check my answers</Button>
			{/if}
		</div>
	</form>
{/if}

<style>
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
		border: 0;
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
		height: 8px;
		margin-top: calc(var(--s-1) * -1);
		border-radius: var(--r-hair);
		background: var(--sf2);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.seg.done::before {
		background: var(--acc);
	}
	.seg.here::before {
		height: 12px;
		margin-top: calc(var(--s-1h) * -1);
		--own-shadow: 0 0 0 2px var(--acc);
		box-shadow: var(--own-shadow);
	}
	.nav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.medal {
		display: inline-grid;
		place-items: center;
		width: 52px;
		height: 52px;
		border-radius: 50%;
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
	/* Below 1024px the tab bar sits at the bottom: keep the bar above it. */
	@media (max-width: 1023.98px) {
		.submit {
			bottom: calc(var(--tabbar-h, var(--s-16)) + env(safe-area-inset-bottom) + var(--s-2));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.medal {
			animation: none;
		}
		.seg::before {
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
	.score {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-3);
	}
	.big {
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
	}
	.small {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.qs {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--gutter);
	}
	.submit {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		position: sticky;
		bottom: var(--gutter);
		padding: var(--s-3) var(--card-pad);
		border-radius: var(--r-lg);
		background: var(--sf);
		border: 1px solid var(--ln);
		box-shadow: var(--shadow);
	}
</style>
