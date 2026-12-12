<script lang="ts" module>
	import type { Action } from '../ui/action.js';
	/** What a round hands up to the docked bar (phone and tablet): its one current action. */
	export type Dock = { primary?: Action; note?: string };
</script>

<script lang="ts">
	// The drill frame (DESIGN.md "Practice drills"): the playing card beside a quiet rail (how
	// it works, the words version, your own best and last). Play or Learn (no clock, no score).
	// A finished round is saved to the person's own results and shows a calm result: never red,
	// never "failed", nothing about anyone else.
	// Under 1024px the round's action and the result's actions sit in ONE docked `ActionBar`
	// mounted here; PickDrill and StreamCheck hand their current action up through `dock`. The
	// inline buttons stay (and work without script) and hide only once the bar is mounted.
	import { onMount, type Snippet } from 'svelte';
	import { invalidate } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import SuggestFix from '../feedback/SuggestFix.svelte';
	import XpEarned from '../game/XpEarned.svelte';
	import { ActionBar, Button, Card, Segmented } from '../ui/index.js';
	import { resultWords, type Drill } from '#lib/practice/drills.js';
	import { appear, countUp } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';

	let {
		drill,
		result,
		guides = [],
		children
	}: {
		drill: Drill;
		result: { best: number; last: number; plays: number } | null;
		/** Guides that exist and go with this drill. */
		guides?: { slug: string; title: string }[];
		children: Snippet<
			[
				{
					learn: boolean;
					finish: (score: number, notes?: string[]) => void;
					round: number;
					dock: (a: Dock | null) => void;
					docked: boolean;
				}
			]
		>;
	} = $props();

	let mode = $state('play');
	let round = $state(0);
	let done = $state<{ score: number; notes: string[] } | null>(null);
	let saved = $state<{ best: number; last: number; plays: number; xp: number } | null>(null);
	let problem = $state('');
	const mine = $derived(saved ?? result);
	const modes = [
		{ value: 'play', label: 'Play' },
		{ value: 'learn', label: 'Learn' }
	];

	// The docked bar: the round's own action, or the result's two.
	let docking = $state<Dock | null>(null);
	let docked = $state(false);
	let railOpen = $state(false);
	onMount(() => {
		docked = true;
	});
	const dock = (a: Dock | null) => {
		docking = a;
	};
	const bar = $derived<Dock | null>(
		done ? { primary: { label: 'Go again', icon: 'resume', onclick: again } } : docking
	);
	function modeChanged() {
		done = null;
		round += 1;
	}

	async function finish(score: number, notes: string[] = []) {
		done = { score, notes };
		problem = '';
		playSound('confirm');
		try {
			const r = await fetch('/my/learn/practice/result', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ drill: drill.id, score })
			});
			if (!r.ok) throw new Error(String(r.status));
			saved = await r.json();
			await invalidate('rota:data');
		} catch {
			problem = 'This round was not saved. Check the connection and have another go.';
		}
	}

	function again() {
		done = null;
		saved = saved ? { ...saved, xp: 0 } : null;
		round += 1;
	}
</script>

<div class="col-rail drill" data-drill={drill.id}>
	<!-- On a phone the switch sits under the page title, full width; from 640px it is in the card header. -->
	<div class="mode-phone">
		<Segmented
			name="drill-mode-phone"
			legend="Play or learn"
			bind:value={mode}
			options={modes}
			onchange={modeChanged}
		/>
	</div>
	<div class="main">
		<!-- The page title already names the drill: the card names what you are doing in it. -->
		<Card
			title={done ? 'Your round' : mode === 'learn' ? 'Learn it, no clock, no score' : 'One round'}
			sem="practice"
			pad="md"
		>
			{#snippet action()}
				<span class="mode-card">
					<Segmented
						name="drill-mode"
						legend="Play or learn"
						bind:value={mode}
						options={modes}
						onchange={modeChanged}
					/>
				</span>
			{/snippet}
			{#if done}
				<section class="result" in:appear aria-live="polite">
					{#key round}
						<p class="score" style:--p={done.score}>
							<span class="n" use:countUp>{done.score}</span><small>out of 100</small>
						</p>
					{/key}
					<h3>
						<Icon name={done.score === 100 ? 'medal' : done.score >= 70 ? 'check' : 'play'} />
						{resultWords(done.score, done.score === 100).title}
					</h3>
					<p>{resultWords(done.score, done.score === 100).line}</p>
					{#if saved}
						<!-- Your own numbers only: never anyone else's, never a loss. -->
						<p class="mine">
							{#if saved.plays > 1 && done.score >= saved.best}
								<Icon name="medal" size={16} /> Your best so far.
							{:else}
								Your best is {saved.best}. Round {saved.plays}.
							{/if}
						</p>
					{/if}
					{#if done.notes.length}
						<h4 class="look">Worth another look</h4>
						<ul class="notes">
							{#each done.notes as n (n)}<li>{n}</li>{/each}
						</ul>
					{/if}
					{#if saved}<XpEarned points={saved.xp} />{/if}
					{#if problem}<p class="note-bad" role="alert">{problem}</p>{/if}
					<div class="row" class:undock={docked}>
						<Button onclick={again} icon="resume">Go again</Button>
						<Button href="/my/learn/practice" variant="secondary">All drills</Button>
					</div>
				</section>
			{:else}
				{#key `${mode}:${round}`}
					{@render children({ learn: mode === 'learn', finish, round, dock, docked })}
				{/key}
			{/if}
		</Card>
	</div>

	<div class="rail">
		<!-- On a phone the rail folds behind this; without script it is simply open. -->
		<button
			type="button"
			class="fold-btn"
			class:js={docked}
			aria-expanded={railOpen}
			aria-controls="drill-rail"
			onclick={() => (railOpen = !railOpen)}
		>
			How it works
			<span class="chev" class:open={railOpen}><Icon name="chevron" size={18} /></span>
		</button>
		<div class="fold" class:shut={docked && !railOpen} id="drill-rail">
			<div class="fold-in">
				<Card sem="help-cards" title="How it works" pad="md">
					<p class="t">{drill.how}</p>
					<p class="t muted">It teaches: {drill.skill}</p>
					<details>
						<summary>In words, without the picture</summary>
						<p class="t">{drill.words}</p>
					</details>
					<SuggestFix doing={`Words in the drill "${drill.title}"`} />
				</Card>
				<Card sem="trend" title="Your rounds" pad="md">
					{#if mine}
						<dl>
							<div>
								<dt>Best</dt>
								<dd>{mine.best}</dd>
							</div>
							<div>
								<dt>Last</dt>
								<dd>{mine.last}</dd>
							</div>
							<div>
								<dt>Rounds</dt>
								<dd>{mine.plays}</dd>
							</div>
						</dl>
					{:else}
						<p class="t muted">Nothing yet. Play when you feel like it.</p>
					{/if}
				</Card>
				{#if guides.length}
					<Card sem="guides" title="Read about it" pad="md">
						<ul class="links">
							{#each guides as g (g.slug)}
								<li><a href="/wiki/{g.slug}">{g.title}</a></li>
							{/each}
						</ul>
					</Card>
				{/if}
			</div>
		</div>
	</div>
</div>

<ActionBar
	primary={bar?.primary}
	secondary={done ? { label: 'All drills', href: '/my/learn/practice' } : undefined}
	note={bar?.note}
	desktop="hide"
	label="Drill actions"
	hidden={!bar?.primary}
/>

<style>
	.main {
		display: grid;
		min-width: 0;
	}
	.mode-phone {
		display: none;
	}
	.mode-card {
		display: contents;
	}
	.look {
		margin: var(--s-2) 0 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink3);
	}
	.fold-btn {
		display: none;
	}
	.fold {
		display: grid;
		grid-template-rows: 1fr;
		min-width: 0;
	}
	.fold-in {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
		min-height: 0;
	}
	@media (max-width: 639.98px) {
		.mode-phone {
			display: block;
		}
		.mode-phone :global(.seg) {
			display: flex;
			width: 100%;
		}
		.mode-phone :global(.opt) {
			flex: 1;
		}
		.mode-phone :global(.opt span) {
			width: 100%;
			min-height: var(--tap);
		}
		.mode-card {
			display: none;
		}
		/* Folded only once script runs: without it the rail is open and the button is hidden. */
		.fold-btn.js {
			display: flex;
			align-items: center;
			justify-content: space-between;
			width: 100%;
			min-height: var(--tap);
			padding: 0 var(--s-4);
			border: 0;
			border-radius: var(--r-lg);
			background: var(--card);
			box-shadow: var(--e-1);
			color: var(--acc);
			font: inherit;
			font-weight: var(--w-semi);
			cursor: pointer;
		}
		.chev {
			display: inline-flex;
			transform: rotate(90deg);
			transition: transform var(--dur-2) var(--ease-out);
		}
		.chev.open {
			transform: rotate(-90deg);
		}
		.rail {
			gap: var(--s-2);
		}
		.fold {
			transition:
				grid-template-rows var(--dur-3) var(--ease-out),
				visibility 0s linear 0s;
		}
		.fold-in {
			overflow: hidden;
		}
		.fold.shut {
			grid-template-rows: 0fr;
			visibility: hidden;
			transition:
				grid-template-rows var(--dur-3) var(--ease-out),
				visibility 0s linear var(--dur-3);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chev,
		.fold,
		.fold.shut {
			transition: none;
		}
	}
	@media (max-width: 1023.98px) {
		.row.undock {
			display: none;
		}
	}
	.result {
		display: grid;
		justify-items: center;
		gap: var(--s-3);
		text-align: center;
		min-height: 22rem;
		align-content: center;
	}
	.result h3 {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-lg);
	}
	.result p {
		margin: 0;
		color: var(--ink2);
	}
	.score {
		display: grid;
		place-content: center;
		width: 9rem;
		aspect-ratio: 1;
		border-radius: 50%;
		background:
			radial-gradient(closest-side, var(--card) 82%, transparent 83% 99%, var(--card) 100%),
			conic-gradient(var(--game-sky) calc(var(--p) * 1%), var(--ln) 0);
	}
	.score .n {
		display: block;
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
		color: var(--ink);
		line-height: var(--lh-none);
	}
	.score small {
		font-size: var(--t-xs);
		color: var(--ink3);
	}
	.result .mine {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.notes {
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--s-3);
	}
	.t {
		margin: 0 0 var(--s-2);
	}
	.muted {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	summary {
		min-height: var(--btn-h);
		display: flex;
		align-items: center;
		cursor: pointer;
		font-weight: var(--w-semi);
		color: var(--acc);
	}
	dl {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--s-2);
		margin: 0;
		text-align: center;
	}
	dt {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	dd {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
	}
	.links {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.links a {
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	@media (pointer: coarse) {
		summary,
		.links a {
			min-height: var(--tap);
		}
	}
</style>
