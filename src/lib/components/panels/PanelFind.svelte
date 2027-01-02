<script lang="ts">
	// A panel trainer, Find it mode (DESIGN.md "Panel trainers"): the "Find it on the panel"
	// practice drill. A prompt names a job in plain words; the learner presses the control on the
	// drawing or picks it from the list (the keyboard and screen-reader path, a complete
	// alternative). One pick a prompt, then the right control is ringed with a sentence of why.
	// Six prompts a round, no clock, no streak, nothing red; a pick that was not the one gets a
	// calm line about what that control does. The round is saved to the person's own practice
	// results like every other drill (the server takes the person from the session).
	import { tick } from 'svelte';
	import Icon from '../Icon.svelte';
	import XpEarned from '../game/XpEarned.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { CHECKING_CHIP } from '#lib/trainers.js';
	import { controlOf, type Panel } from '#lib/panels/index.js';
	import {
		answerNames,
		buildRound,
		isRight,
		missLine,
		scoreFinds,
		type FindPrompt
	} from '#lib/panels/find.js';
	import { appear } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';
	import PanelFigure from './PanelFigure.svelte';
	import PanelList from './PanelList.svelte';

	let { panel, plays = 0, checked }: { panel: Panel; plays?: number; checked: boolean } = $props();

	// Rounds already played pick the round, so a new visit starts on a different six. Read once:
	// saving a round must not reshuffle the one on screen.
	// svelte-ignore state_referenced_locally
	const base = plays;
	let round = $state(0);
	const prompts = $derived(buildRound(panel.id, (base + round) * 101 + 7));

	let at = $state(0);
	let picked = $state<string | null>(null);
	let log = $state<{ prompt: FindPrompt; picked: string }[]>([]);
	let done = $state(false);
	let saved = $state<{ xp: number } | null>(null);
	let problem = $state('');

	const q = $derived(prompts[at]);
	const answered = $derived(picked !== null);
	const right = $derived(!!q && isRight(q, picked));
	const result = $derived(scoreFinds(log.map((l) => isRight(l.prompt, l.picked))));
	const again = $derived(log.filter((l) => !isRight(l.prompt, l.picked)));

	let said = $state<HTMLElement>();
	let promptEl = $state<HTMLElement>();

	async function pick(id: string) {
		if (answered || !q) return;
		picked = id;
		log = [...log, { prompt: q, picked: id }];
		playSound('tick');
		await tick();
		// The answer is the next thing to read, by eye and by screen reader: all of it with its button
		// (on a phone only its heading used to come up over the tab bar).
		said?.focus({ preventScroll: true });
		said?.closest('section')?.scrollIntoView({ block: 'nearest' });
	}

	async function next() {
		if (at + 1 >= prompts.length) return finish();
		at += 1;
		picked = null;
		await tick();
		promptEl?.focus({ preventScroll: true });
		promptEl?.closest('section')?.scrollIntoView({ block: 'nearest' });
	}

	async function finish() {
		done = true;
		problem = '';
		playSound('confirm');
		try {
			const r = await fetch('/my/learn/practice/result', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ drill: 'find-on-panel', score: result.score })
			});
			if (!r.ok) throw new Error(String(r.status));
			saved = await r.json();
		} catch {
			problem = 'This round was not saved. Check the connection and have another go.';
		}
	}

	function goAgain() {
		round += 1;
		at = 0;
		picked = null;
		log = [];
		saved = null;
		done = false;
	}
</script>

{#if done}
	<section class="end" in:appear aria-labelledby="find-end-head">
		<p class="readout">Round finished</p>
		<h2 id="find-end-head">
			<Icon name={result.clean ? 'medal' : 'target'} size={22} />
			{result.first} of {result.of} found first time
		</h2>
		{#if result.clean}
			<p>Every one found first time. That is a clean run.</p>
		{:else}
			<p>Worth another look, whenever you like:</p>
			<ul class="again">
				{#each again as l (l.prompt.id)}
					<li>
						<a href="/my/learn/panels/{panel.id}?c={encodeURIComponent(l.prompt.answers[0])}">
							<Icon name="search" size={16} />
							<span>
								<strong>{answerNames(panel, l.prompt)}</strong>
								<small>{l.prompt.situation}</small>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
		{#if saved}<XpEarned points={saved.xp} />{/if}
		{#if problem}<p class="note" role="alert">{problem}</p>{/if}
		{#if !checked}<p class="note">
				{CHECKING_CHIP}: the words are not yet ticked off at the booth.
			</p>{/if}
		<div class="row">
			<Button onclick={goAgain} icon="resume">Go again</Button>
			<Button href="/my/learn/practice" variant="secondary">All drills</Button>
		</div>
	</section>
{:else if q}
	<div class="find">
		<section class="prompt" aria-labelledby="find-prompt">
			<p class="readout">{at + 1} of {prompts.length}</p>
			<h2 id="find-prompt" tabindex="-1" bind:this={promptEl}>{q.situation}</h2>
			<p class="ask">Which control do you reach for?</p>
		</section>

		<section class="stage" aria-label="The panel">
			<PanelFigure
				{panel}
				disabled={answered}
				ringed={answered ? q.answers : []}
				mine={answered && !right ? picked : null}
				onpick={pick}
			/>
			<p class="tip" role="status">
				{#if !answered}
					<Icon name="target" size={16} />Press a control on the drawing, or pick from the list.
				{/if}
			</p>
		</section>

		<div class="all">
			<PanelList
				{panel}
				disabled={answered}
				ringed={answered ? q.answers : []}
				mine={answered && !right ? picked : null}
				onpick={pick}
			/>
		</div>

		<section class="said" class:waiting={!answered} aria-labelledby="find-said">
			{#if answered}
				<div in:appear>
					<h2 id="find-said" tabindex="-1" bind:this={said}>
						<Icon name={right ? 'check' : 'info'} size={20} />
						{right ? 'Found it' : `It is ${answerNames(panel, q)}`}
					</h2>
					{#if !right && picked}<p>{missLine(panel, q, picked)}</p>{/if}
					<p><strong>Why:</strong> {q.why}</p>
					{#if controlOf(panel, q.answers[0])}
						<p class="fine">
							{controlOf(panel, q.answers[0])?.words.sunday}
						</p>
					{/if}
					<div class="row">
						<Button iconEnd="arrow-right" onclick={next}>
							{at + 1 >= prompts.length ? 'See how it went' : 'Next one'}
						</Button>
					</div>
				</div>
			{:else}
				<h2 id="find-said" class="quiet">One pick each, no clock.</h2>
				<p class="fine">After you pick, the right control is ringed and you see why.</p>
			{/if}
		</section>
	</div>
{/if}

<style>
	.find {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: minmax(0, 1fr);
		grid-template-areas: 'prompt' 'stage' 'said' 'all';
	}
	.prompt {
		grid-area: prompt;
	}
	.stage {
		grid-area: stage;
		display: grid;
		gap: var(--s-2);
		min-width: 0;
		align-content: start;
	}
	.all {
		grid-area: all;
		min-width: 0;
	}
	.said {
		grid-area: said;
	}
	@media (min-width: 1024px) {
		.find {
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem);
			grid-template-areas: 'stage prompt' 'stage said' 'all all';
			grid-template-rows: auto 1fr auto;
		}
		.said {
			align-self: start;
		}
	}
	.prompt,
	.said,
	.end {
		min-width: 0;
		padding: var(--card-pad);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--elev-raised);
	}
	.readout {
		margin: 0 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	h2 {
		margin: 0;
		font-size: var(--t-lg);
		line-height: var(--lh-head);
	}
	h2:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 4px;
		border-radius: var(--r-sm);
	}
	.prompt h2 {
		font-size: var(--t-xl);
		text-wrap: pretty;
	}
	.ask,
	.fine,
	.tip {
		margin: var(--s-2) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.tip {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 1.5em;
		margin: 0;
	}
	.said p {
		margin: var(--s-2) 0 0;
	}
	.said p.fine {
		color: var(--ink2);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
	.end {
		display: grid;
		gap: var(--s-3);
		justify-items: start;
		max-width: 44rem;
	}
	.end h2 {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-xl);
	}
	.end p {
		margin: 0;
		color: var(--ink2);
	}
	.end .row {
		margin-top: 0;
	}
	.again {
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.again a {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
	}
	.again a:hover {
		background: var(--sf2);
	}
	.again a > :global(svg) {
		flex: none;
		margin-top: var(--s-1);
		color: var(--acc);
	}
	.again span {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.again strong {
		color: var(--acc);
	}
	.again small {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.note {
		color: var(--ink);
	}
</style>
