<script lang="ts">
	// The quiz body. One question at a time (a strip of segments on top, Back and Next at the
	// bottom, "Check my answers" on the last), like a lesson app; without scripts every question
	// shows on one page. After submitting: the score in words, a medal on a pass, then each
	// question with the right answer and why. A miss is calm (neutral), never red. The page owns
	// the form result; "Try again" asks it to clear.
	import { onMount, tick } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import type { Marked } from '#lib/courses.js';

	let {
		quiz: q,
		base,
		marked,
		message = '',
		onagain
	}: {
		quiz: { passMark: number; questions: { id: string; prompt: string; choices: string[] }[] };
		base: string;
		marked: Marked | null;
		message?: string;
		onagain: () => void;
	} = $props();

	let chosen = $state<Record<string, number>>({});
	let busy = $state(false);
	const answered = $derived(q.questions.filter((x) => chosen[x.id] !== undefined).length);
	const result = (id: string) => marked?.results.find((r) => r.id === id);

	let ready = $state(false);
	let step = $state(0);
	onMount(() => (ready = true));
	const last = $derived(step === q.questions.length - 1);
	const current = $derived(q.questions[step]);

	async function go(to: number) {
		step = Math.max(0, Math.min(q.questions.length - 1, to));
		await tick();
		document.getElementById('qn-' + q.questions[step].id)?.focus();
	}

	function again() {
		chosen = {};
		step = 0;
		onagain();
		window.scrollTo({ top: 0 });
	}
</script>

{#if message}
	<p class="note-bad" role="alert">{message}</p>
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
					? 'Course finished. It is on your milestones now, and the coordinators can see it.'
					: 'Read the answers below, have another look at the lessons if you like, and go again.'}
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
		{#each q.questions as x, i (x.id)}
			{@const r = result(x.id)}
			<li>
				<Card level={3}>
					<div class="stack">
						<p class="qn">
							Question {i + 1}
							<Badge tone={r?.right ? 'ok' : 'neutral'}>
								{r?.right ? 'Right' : 'Not this time'}
							</Badge>
						</p>
						<p class="prompt">{x.prompt}</p>
						<ul class="answers" role="list">
							{#each x.choices as c, ci (ci)}
								<li
									class:right={r?.answer === ci}
									class:mine={r?.chosen === ci && r?.answer !== ci}
								>
									{#if r?.answer === ci}<Icon name="check" size={18} />{/if}
									<span>{c}</span>
									{#if r?.answer === ci}<span class="tag">Right answer</span>{/if}
									{#if r?.chosen === ci && r?.answer !== ci}<span class="tag">
											Your answer
										</span>{/if}
								</li>
							{/each}
						</ul>
						{#if r?.chosen === null}<p class="small">You left this one blank.</p>{/if}
						{#if r?.why}<p class="why">{r.why}</p>{/if}
					</div>
				</Card>
			</li>
		{/each}
	</ol>
{:else if q.questions.length === 0}
	<Card title="No quiz yet" level={2}>
		<p class="small">This course has no questions yet. Ticking the lessons is enough for now.</p>
	</Card>
{:else}
	<form method="POST" use:busyEnhance={{ busy: (b) => (busy = b), reset: false }} class="stack">
		{#if ready}
			<ol class="strip" role="list" aria-label="Questions">
				{#each q.questions as x, i (x.id)}
					<li>
						<button
							type="button"
							class="seg"
							class:done={chosen[x.id] !== undefined}
							class:here={i === step}
							aria-current={i === step ? 'step' : undefined}
							onclick={() => go(i)}
						>
							<span class="visually-hidden">
								Question {i + 1}{chosen[x.id] !== undefined ? ', answered' : ''}
							</span>
						</button>
					</li>
				{/each}
			</ol>
		{/if}
		<ol class="qs" role="list">
			{#each q.questions as x, i (x.id)}
				<li hidden={ready && i !== step}>
					<fieldset class="q" class:one={ready}>
						<legend>
							<span class="qn" id="qn-{x.id}" tabindex="-1">
								Question {i + 1} of {q.questions.length}
							</span>
							<span class="prompt">{x.prompt}</span>
						</legend>
						<div class="choices">
							{#each x.choices as c, ci (ci)}
								<label class="choice" class:on={chosen[x.id] === ci}>
									<input
										type="radio"
										name="q:{x.id}"
										value={ci}
										checked={chosen[x.id] === ci}
										onchange={() => (chosen[x.id] = ci)}
									/>
									<span>{c}</span>
								</label>
							{/each}
						</div>
					</fieldset>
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
						<Button type="submit" size="lg" {busy} disabled={chosen[current.id] === undefined}>
							Check my answers
						</Button>
					{:else}
						<Button
							type="button"
							size="lg"
							iconEnd="arrow-right"
							disabled={chosen[current.id] === undefined}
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
		gap: 4px;
	}
	.strip li {
		flex: 1;
		min-width: 0;
	}
	.seg {
		display: block;
		width: 100%;
		height: 44px;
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
		margin-top: -4px;
		border-radius: 4px;
		background: var(--sf2);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.seg.done::before {
		background: var(--acc);
	}
	.seg.here::before {
		height: 12px;
		margin-top: -6px;
		box-shadow: 0 0 0 2px var(--acc);
	}
	.q.one {
		animation: in var(--dur-2) var(--ease-out) both;
	}
	.qn:focus {
		outline: none;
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
		animation: pop 360ms var(--ease-out) both;
	}
	@keyframes in {
		from {
			opacity: 0;
			transform: translateX(8px);
		}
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
	@media (max-width: 1023px) {
		.submit {
			bottom: calc(var(--tabbar-h, 64px) + env(safe-area-inset-bottom) + 8px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.q.one,
		.medal {
			animation: none;
		}
		.seg::before {
			transition: none;
		}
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
		font-weight: 700;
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
	.q {
		margin: 0;
		padding: var(--card-pad);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		min-width: 0;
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
	.prompt {
		display: block;
		margin: var(--s-1) 0 var(--s-3);
		font-weight: 600;
		font-size: var(--t-md);
	}
	.choices {
		display: grid;
		gap: var(--s-2);
	}
	.choice {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		min-height: 44px;
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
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
	.answers {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-2);
	}
	.answers li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-md);
		border: 1px solid var(--ln);
		color: var(--ink2);
	}
	.answers li.right {
		border-color: var(--ok);
		background: var(--okbg);
		color: var(--ink);
	}
	.answers li.mine {
		border-style: dashed;
		color: var(--ink);
	}
	.tag {
		margin-left: auto;
		font-size: var(--t-xs);
		font-weight: 600;
	}
	.why {
		margin: 0;
		padding-left: var(--s-3);
		border-left: 3px solid var(--ln);
	}
</style>
