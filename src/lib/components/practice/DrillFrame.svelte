<script lang="ts">
	// The drill frame (DESIGN.md "Practice drills"): the playing card beside a quiet rail (how
	// it works, the words version, your own best and last). Play or Learn (no clock, no score).
	// A finished round is saved to the person's own results and shows a calm result: never red,
	// never "failed", nothing about anyone else.
	import type { Snippet } from 'svelte';
	import { invalidate } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import SuggestFix from '../feedback/SuggestFix.svelte';
	import XpEarned from '../game/XpEarned.svelte';
	import { Button, Card, Segmented } from '../ui/index.js';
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
			[{ learn: boolean; finish: (score: number, notes?: string[]) => void; round: number }]
		>;
	} = $props();

	let mode = $state('play');
	let round = $state(0);
	let done = $state<{ score: number; notes: string[] } | null>(null);
	let saved = $state<{ best: number; last: number; plays: number; xp: number } | null>(null);
	let problem = $state('');
	const mine = $derived(saved ?? result);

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
	<div class="main">
		<Card title={drill.title} sem="academy" pad="md">
			{#snippet action()}
				<Segmented
					name="drill-mode"
					legend="Play or learn"
					bind:value={mode}
					options={[
						{ value: 'play', label: 'Play' },
						{ value: 'learn', label: 'Learn' }
					]}
					onchange={() => {
						done = null;
						round += 1;
					}}
				/>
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
					{#if done.notes.length}
						<ul class="notes">
							{#each done.notes as n (n)}<li>{n}</li>{/each}
						</ul>
					{/if}
					{#if saved}<XpEarned points={saved.xp} />{/if}
					{#if problem}<p class="note-bad" role="alert">{problem}</p>{/if}
					<div class="row">
						<Button onclick={again} icon="resume">Go again</Button>
						<Button href="/my/learn/practice" variant="secondary">All drills</Button>
					</div>
				</section>
			{:else}
				{#key `${mode}:${round}`}
					{@render children({ learn: mode === 'learn', finish, round })}
				{/key}
			{/if}
		</Card>
	</div>

	<div class="rail">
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

<style>
	.main {
		display: grid;
		min-width: 0;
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
