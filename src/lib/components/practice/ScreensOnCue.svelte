<script lang="ts">
	// "Screens on cue": the slides trainer's Check yourself drill. A moment from a service and
	// four things you could press; every pick says what the screens would show, so a wrong pick
	// is calm and still teaches. No clock. Learn mode marks the right choice first.
	import { singleKeys } from '#lib/single-keys.svelte.js';
	import { keyContext, singleKeyAllowed } from '#lib/shortcuts.js';
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import { screensRound, scoreScreens } from '#lib/practice/screens-on-cue.js';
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

	const list = $derived(screensRound(round * 97 + 11));
	let at = $state(0);
	let tried = $state<number[]>([]);
	let counts: number[] = [];
	const q = $derived(list[at]);
	const solved = $derived(!!q && tried.includes(q.right));
	const lastPick = $derived(tried.at(-1));

	function pick(i: number) {
		if (solved || tried.includes(i)) return;
		tried = [...tried, i];
		playSound('tick');
		if (i === q.right && !learn) counts = [...counts, tried.length];
	}

	function next() {
		if (at + 1 >= list.length) {
			if (!learn) {
				const s = scoreScreens(counts);
				return finish(s.score, [
					`${counts.filter((c) => c === 1).length} of ${counts.length} were right first time.`
				]);
			}
			at = 0;
		} else at += 1;
		tried = [];
	}

	function key(e: KeyboardEvent) {
		if (!singleKeyAllowed(e, keyContext(e, singleKeys.on))) return;
		if ((e.target as HTMLElement).closest('input, textarea, [role="radiogroup"]')) return;
		const n = Number(e.key);
		if (q && n >= 1 && n <= q.choices.length) pick(n - 1);
	}
</script>

<svelte:window onkeydown={key} />

<div class="screens">
	<div class="top">
		<p class="situation"><Icon name="slides" size={18} /> {q.situation}</p>
		<span class="count">{at + 1} of {list.length}</span>
	</div>
	<p class="live"><span class="tag"><Icon name="live" size={14} /> Live</span> {q.live}</p>
	<p>What do you press?</p>
	<ol>
		{#each q.choices as c, i (c.action)}
			<li>
				<button
					type="button"
					class:right={tried.includes(i) && i === q.right}
					class:not={tried.includes(i) && i !== q.right}
					class:hint={learn && !solved && i === q.right}
					aria-pressed={tried.includes(i)}
					onclick={() => pick(i)}
				>
					<span class="k" aria-hidden="true">{i + 1}</span>
					<span class="o">{c.label}</span>
					{#if tried.includes(i)}
						<span class="then">
							<Icon name={i === q.right ? 'check' : 'info'} size={16} />
							{c.then}
						</span>
					{:else if learn && i === q.right}
						<span class="then"><Icon name="bulb" size={16} /> Try this one</span>
					{/if}
				</button>
			</li>
		{/each}
	</ol>
	<div aria-live="polite">
		{#if solved}
			<p in:appear>{q.why}</p>
		{:else if lastPick !== undefined}
			<p class="said">On the screens: {q.choices[lastPick].then} Try another.</p>
		{/if}
	</div>
	<div class="row">
		{#if solved}
			<Button iconEnd="arrow-right" onclick={next}>
				{at + 1 >= list.length ? (learn ? 'Start over' : 'See result') : 'Next one'}
			</Button>
		{/if}
	</div>
	<p class="count kbd-only">Keys 1 to 4 pick an answer.</p>
</div>

<style>
	.screens {
		display: grid;
		gap: var(--s-3);
		min-height: 22rem;
		align-content: start;
	}
	p {
		margin: 0;
	}
	.top {
		display: flex;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.situation {
		display: flex;
		gap: var(--s-2);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.situation :global(svg) {
		flex-shrink: 0;
		margin-top: var(--s-1);
	}
	.count {
		font-size: var(--t-sm);
		color: var(--ink3);
		white-space: nowrap;
	}
	.live {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
	}
	.tag {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--ppbg);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	ol {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		grid-auto-rows: 1fr;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
	}
	button {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-content: center;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: 5rem;
		padding: var(--s-3) var(--s-4);
		border: 2px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-2) var(--ease-out),
			transform var(--dur-1) var(--press);
	}
	button:active {
		transform: scale(0.99);
	}
	button.right {
		border-color: var(--game-sky);
		background: color-mix(in srgb, var(--game-sky) 10%, var(--sf));
	}
	button.not {
		border-style: dashed;
		color: var(--ink2);
	}
	button.hint {
		border-color: var(--game-gold);
	}
	.k {
		grid-row: span 2;
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		background: var(--sf2);
		font-weight: var(--w-bold);
		font-size: var(--t-sm);
	}
	.o {
		font-weight: var(--w-semi);
	}
	.then {
		display: inline-flex;
		align-items: flex-start;
		gap: var(--s-1);
		font-size: var(--t-sm);
	}
	.said {
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
	.row {
		display: flex;
		justify-content: center;
		min-height: var(--btn-h);
	}
</style>
