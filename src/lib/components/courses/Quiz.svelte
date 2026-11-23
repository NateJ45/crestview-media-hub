<script lang="ts">
	// The quiz body: the questions as radio rows with a sticky "n of m answered" bar, or after
	// submitting, the score in words and each question with the right answer and why. A miss is
	// calm (neutral), never red. The page owns the form result; "Try again" asks it to clear.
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

	function again() {
		chosen = {};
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
				<span class="big">{marked.score}%</span>
				<span>{marked.right} of {marked.total} right. {q.passMark}% passes.</span>
			</p>
			<p class="small">
				{marked.passed
					? 'Well done. It shows on your learning and the coordinators can see it.'
					: 'Read the answers below, have another look at the lessons if you like, and go again.'}
			</p>
			<div class="row">
				{#if marked.passed}
					<Button href="/my/learn" iconEnd="arrow-right">Back to courses</Button>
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
		<ol class="qs" role="list">
			{#each q.questions as x, i (x.id)}
				<li>
					<fieldset class="q">
						<legend>
							<span class="qn">Question {i + 1} of {q.questions.length}</span>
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
			<Button type="submit" size="lg" {busy}>Check my answers</Button>
		</div>
	</form>
{/if}

<style>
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
