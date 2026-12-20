<script lang="ts">
	// "Which first?": a symptom and four checks, made from the hub's own help cards. No clock.
	import { singleKeys } from '#lib/single-keys.svelte.js';
	import { keyContext, singleKeyAllowed } from '#lib/shortcuts.js';
	import Icon from '../Icon.svelte';
	import { Button, EmptyState } from '../ui/index.js';
	import { questionsFrom, scoreQuestions, type CardLike } from '#lib/practice/which-first.js';
	import { appear } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';

	let {
		learn,
		round,
		cards,
		finish
	}: {
		learn: boolean;
		round: number;
		cards: CardLike[];
		finish: (score: number, notes?: string[]) => void;
	} = $props();

	const list = $derived(questionsFrom(cards, round * 101 + 3));
	let at = $state(0);
	let tried = $state<number[]>([]);
	let counts: number[] = [];
	const q = $derived(list[at]);
	const solved = $derived(!!q && tried.includes(q.answer));

	function pick(i: number) {
		if (solved || tried.includes(i)) return;
		tried = [...tried, i];
		playSound('tick');
		if (i === q.answer && !learn) counts = [...counts, tried.length];
	}

	function next() {
		if (at + 1 >= list.length) {
			if (!learn) {
				const s = scoreQuestions(counts);
				return finish(s.score, [
					`${counts.filter((c) => c === 1).length} of ${counts.length} first picks were the first check.`
				]);
			}
			at = 0;
		} else at += 1;
		tried = [];
	}

	function key(e: KeyboardEvent) {
		if (!singleKeyAllowed(e, keyContext(e, singleKeys.on))) return;
		const n = Number(e.key);
		if (q && n >= 1 && n <= q.options.length) pick(n - 1);
	}
</script>

<svelte:window onkeydown={key} />

{#if !q}
	<EmptyState title="No help cards to practise with yet" icon="help" />
{:else}
	<div class="which">
		<div class="top">
			<p class="symptom"><Icon name="alert" size={18} /> {q.symptom}</p>
			<span class="count">{at + 1} of {list.length}</span>
		</div>
		<p>What do you check first?</p>
		<ol>
			{#each q.options as o, i (o)}
				<li>
					<button
						type="button"
						class:right={tried.includes(i) && i === q.answer}
						class:not={tried.includes(i) && i !== q.answer}
						class:hint={learn && !solved && i === q.answer}
						aria-pressed={tried.includes(i)}
						onclick={() => pick(i)}
					>
						<span class="k" aria-hidden="true">{i + 1}</span>
						<span class="o">{o}</span>
						{#if tried.includes(i) && i === q.answer}
							<span class="mark"><Icon name="check" size={16} /> First</span>
						{:else if tried.includes(i)}
							<span class="mark">Later</span>
						{:else if learn && i === q.answer}
							<span class="mark"><Icon name="bulb" size={16} /> Start here</span>
						{/if}
					</button>
				</li>
			{/each}
		</ol>
		<div aria-live="polite">
			{#if solved}
				<p in:appear>
					The help card puts that first: it is quick and often the cause.
					<a href="/my/help?card={q.card}">Open the card</a>
				</p>
			{:else if tried.length}
				<p class="said">That one comes later. Try another.</p>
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
{/if}

<style>
	.which {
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
	.symptom {
		display: flex;
		gap: var(--s-2);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.count {
		font-size: var(--t-sm);
		color: var(--ink3);
		white-space: nowrap;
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
		color: var(--ink3);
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
	.mark {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.said {
		color: var(--warn);
		font-weight: var(--w-semi);
	}
	a {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.row {
		display: flex;
		justify-content: center;
		min-height: var(--btn-h);
	}
</style>
