<script lang="ts">
	// "Fix the cut": a drawn edit timeline for a short recap with one clip that lets it down.
	// Tap that clip. Every clip is also written out in words, each a button, so the problem can
	// be found without seeing the drawing.
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import ShotArt from './ShotArt.svelte';
	import {
		clipWords,
		cutRound,
		scoreCuts,
		totalSecs,
		type Clip
	} from '#lib/practice/fix-the-cut.js';
	import { appear } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';

	let {
		learn,
		round,
		finish
	}: {
		learn: boolean;
		round: number;
		finish: (score: number, notes?: string[]) => void;
	} = $props();

	const list = $derived(cutRound(round * 41 + 9));
	let at = $state(0);
	let tries = $state(0);
	let solved = $state(false);
	let wrong = $state<string[]>([]);
	let said = $state('');
	let counts: number[] = [];

	const line = $derived(list[at]);
	const answer = $derived(line.clips.find((c) => c.id === line.answer));
	const last = $derived(at + 1 >= list.length);

	const audioWord = (c: Clip) =>
		c.audio === 'speech' ? 'Speech' : c.audio === 'music' ? 'Music' : 'Room';

	function pick(c: Clip) {
		if (solved) return;
		playSound('tick');
		if (c.id === line.answer) {
			solved = true;
			said = '';
			if (!learn) {
				tries += 1;
				counts = [...counts, tries];
			}
			return;
		}
		if (!learn) tries += 1;
		if (!wrong.includes(c.id)) wrong = [...wrong, c.id];
		said = 'Not that one. That clip is fine for this brief. Look again.';
	}

	function next() {
		if (last) {
			if (!learn)
				return finish(scoreCuts(counts).score, [
					`${counts.filter((t) => t === 1).length} of ${counts.length} found first time.`
				]);
			at = 0;
		} else at += 1;
		tries = 0;
		solved = false;
		wrong = [];
		said = '';
	}

	const mark = (c: Clip) =>
		solved && c.id === line.answer ? 'found' : wrong.includes(c.id) ? 'tried' : '';
</script>

<div class="cut">
	<div class="top">
		<div>
			<p class="brief"><Icon name="video" size={18} /> {line.brief}</p>
			<p class="len">Total length: {totalSecs(line)} seconds</p>
		</div>
		<span class="count">{at + 1} of {list.length}</span>
	</div>

	<ul class="track" aria-label="Edit timeline, clips in order">
		{#each line.clips as c (c.id)}
			<li class="slot" style:--secs={c.secs}>
				<button
					type="button"
					class="clip {mark(c)}"
					class:hint={learn && !solved && c.id === line.answer}
					aria-label={clipWords(c)}
					onclick={() => pick(c)}
				>
					<span class="thumb" aria-hidden="true"><ShotArt shot={c.shot} /></span>
					<span class="meta" aria-hidden="true">
						<span class="lab">{c.label}</span>
						<span class="secs">{c.secs}s</span>
					</span>
					{#if learn && !solved && c.id === line.answer}
						<span class="look" aria-hidden="true"><Icon name="target" size={14} /> Look here</span>
					{/if}
				</button>
				<span class="audio" aria-hidden="true">
					<span class="chip">{audioWord(c)}</span>
					{#if c.audio === 'speech' && c.captions}<span class="chip cc">CC</span>{/if}
				</span>
			</li>
		{/each}
	</ul>

	<details open={false}>
		<summary>The clips in words</summary>
		<ul class="words">
			{#each line.clips as c (c.id)}
				<li>
					<button
						type="button"
						class="w {mark(c)}"
						class:hint={learn && !solved && c.id === line.answer}
						onclick={() => pick(c)}
					>
						{clipWords(c)}{learn && !solved && c.id === line.answer ? ' Look here.' : ''}
					</button>
				</li>
			{/each}
		</ul>
	</details>

	<div aria-live="polite">
		{#if said && !solved}<p class="said">{said}</p>{/if}
		{#if solved && answer}
			<div class="answer" in:appear>
				<p>
					<Icon name="check" size={18} />
					<strong>It was “{answer.label}”.</strong>
					{line.explain}
				</p>
			</div>
		{/if}
	</div>

	<div class="row">
		{#if solved}
			<Button iconEnd="arrow-right" onclick={next}>
				{last ? (learn ? 'Start over' : 'See result') : 'Next one'}
			</Button>
		{:else}
			<p class="count">Tap the clip that lets the recap down.</p>
		{/if}
	</div>
</div>

<style>
	.cut {
		display: grid;
		gap: var(--s-3);
		align-content: start;
	}
	p {
		margin: 0;
	}
	.top {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.brief {
		display: flex;
		gap: var(--s-2);
		font-weight: var(--w-bold);
	}
	.brief :global(svg) {
		flex: none;
		margin-top: var(--s-1);
	}
	.len {
		font-size: var(--t-sm);
		color: var(--ink3);
		margin-top: var(--s-1);
	}
	.count {
		font-size: var(--t-sm);
		color: var(--ink3);
		white-space: nowrap;
	}
	.track {
		list-style: none;
		margin: 0;
		padding: var(--s-2);
		display: flex;
		gap: var(--s-2);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	.slot {
		flex: var(--secs) 1 0;
		min-width: 4.5rem;
		display: grid;
		grid-template-rows: 1fr auto;
		gap: var(--s-1);
	}
	button {
		font: inherit;
		color: var(--ink);
		cursor: pointer;
	}
	button:focus-visible {
		outline: 3px solid var(--game-sky);
		outline-offset: 2px;
	}
	.clip {
		position: relative;
		display: grid;
		gap: var(--s-1);
		align-content: start;
		min-height: 44px;
		padding: var(--s-1);
		border: 2px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		text-align: left;
		transition:
			border-color var(--dur-2) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	.clip:active {
		transform: scale(0.98);
	}
	.thumb {
		display: block;
		border-radius: var(--r-sm);
		overflow: hidden;
		line-height: var(--lh-tight);
	}
	.thumb :global(svg) {
		width: 100%;
		height: auto;
	}
	.meta {
		display: grid;
		gap: 0;
		min-width: 0;
	}
	.lab {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		overflow-wrap: anywhere;
	}
	.secs {
		font-size: var(--t-xs);
		color: var(--ink3);
	}
	.audio {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
		padding: 0 var(--s-h);
	}
	.chip {
		font-size: var(--t-xs);
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf);
		border: 1px solid var(--ln);
		color: var(--ink2);
	}
	.chip.cc {
		font-weight: var(--w-bold);
	}
	.clip.found,
	.w.found {
		border-color: var(--game-sky);
		background: color-mix(in srgb, var(--game-sky) 10%, var(--sf));
	}
	.clip.tried,
	.w.tried {
		border-style: dashed;
		color: var(--ink3);
	}
	.clip.hint,
	.w.hint {
		border-color: var(--game-gold);
	}
	.look {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	details summary {
		display: flex;
		align-items: center;
		min-height: 44px;
		cursor: pointer;
		font-weight: var(--w-semi);
		color: var(--acc);
	}
	.words {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.w {
		width: 100%;
		min-height: 44px;
		padding: var(--s-2) var(--s-3);
		border: 2px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		font-size: var(--t-sm);
		text-align: left;
		transition: border-color var(--dur-2) var(--ease-out);
	}
	.said {
		color: var(--warn);
		font-weight: var(--w-semi);
	}
	.answer p {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
		align-items: start;
	}
	.row {
		display: flex;
		justify-content: center;
		min-height: var(--btn-h);
		align-items: center;
	}
	/* On a phone the timeline is a vertical list so nothing scrolls sideways. */
	@media (max-width: 639.98px) {
		.track {
			flex-direction: column;
		}
		.slot {
			flex: none;
			min-width: 0;
			grid-template-rows: none;
		}
		.clip {
			grid-template-columns: clamp(4.5rem, 28%, 7rem) minmax(0, 1fr);
			align-items: center;
			gap: var(--s-1) var(--s-2);
		}
		.look {
			grid-column: 2;
		}
		.lab {
			overflow-wrap: normal;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.clip,
		.w {
			transition: none;
		}
		.clip:active {
			transform: none;
		}
	}
</style>
