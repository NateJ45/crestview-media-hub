<script lang="ts">
	// The shared player for the "pick one" creative drills (Shoot or skip, Recap clip, On air?,
	// Fix or flag): choice questions, sometimes a drawn picture, a tally lamp or picture
	// options, and sometimes one "put these in order". Marked like Stream check: first pick
	// counts most, the order question by how many checks it took. No clock. A wrong pick is calm
	// and says why.
	import Icon from '../Icon.svelte';
	import StatusLamp from '../ui/StatusLamp.svelte';
	import ShotArt from './ShotArt.svelte';
	import { Button, IconButton } from '../ui/index.js';
	import { orderIsRight, scorePicks, type PickQuestion } from '#lib/practice/questions.js';
	import type { IconName } from '#lib/cue-grid.js';
	import { appear } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';

	let {
		learn,
		questions,
		icon,
		finish,
		columns = 'auto'
	}: {
		learn: boolean;
		questions: PickQuestion[];
		icon: IconName | string;
		finish: (score: number, notes?: string[]) => void;
		columns?: 'auto' | 'one';
	} = $props();

	let at = $state(0);
	let tried = $state<number[]>([]);
	let order = $state<string[]>([]);
	let checks = $state(0);
	let orderOk = $state(false);
	let said = $state('');
	let counts: number[] = [];
	const q = $derived(questions[at]);
	// A new round starts from the top.
	$effect.pre(() => {
		void questions;
		at = 0;
		tried = [];
		checks = 0;
		orderOk = false;
		said = '';
		counts = [];
	});
	$effect.pre(() => {
		if (q?.kind === 'order') order = [...q.start];
	});
	const solved = $derived(!!q && (q.kind === 'choice' ? tried.includes(q.answer) : orderOk));
	const pictures = $derived(q?.kind === 'choice' && q.options.some((o) => o.shot));
	const one = $derived(
		q?.kind === 'choice' && columns === 'one' && q.options.every((o) => !o.shot)
	);
	const tallyWord = {
		live: 'Your camera is live',
		next: 'Your camera is next',
		off: 'Your camera is off'
	};

	function pick(i: number) {
		if (!q || q.kind !== 'choice' || solved || tried.includes(i)) return;
		tried = [...tried, i];
		playSound('tick');
		if (i === q.answer && !learn) counts = [...counts, tried.length];
	}

	function shift(from: number, to: number) {
		if (solved || to < 0 || to >= order.length) return;
		const next = [...order];
		const [x] = next.splice(from, 1);
		next.splice(to, 0, x);
		order = next;
		said = `${x} is now ${to + 1} of ${order.length}.`;
	}

	function check() {
		if (!q || q.kind !== 'order') return;
		checks += 1;
		playSound('tick');
		orderOk = orderIsRight(q.steps, order);
		said = orderOk ? '' : 'Not quite yet. Think about what has to come first.';
		if (orderOk && !learn) counts = [...counts, checks];
	}

	function next() {
		if (at + 1 >= questions.length) {
			if (!learn) {
				const s = scorePicks(counts);
				return finish(s.score, [
					`${counts.filter((c) => c === 1).length} of ${counts.length} right first time.`
				]);
			}
			at = 0;
		} else at += 1;
		tried = [];
		checks = 0;
		orderOk = false;
		said = '';
	}
</script>

{#if q}
	<div class="pd">
		{#if q.kind === 'choice' && q.tally}
			<div class="tally">
				<StatusLamp state={q.tally} />
				<p class="tw">{tallyWord[q.tally]}</p>
			</div>
		{/if}

		{#if q.kind === 'choice' && q.shot}
			<div class="art"><ShotArt shot={q.shot} /></div>
		{/if}

		<div class="top">
			<p class="prompt"><Icon name={icon as IconName} size={18} /> {q.prompt}</p>
			<span class="count">{at + 1} of {questions.length}</span>
		</div>

		{#if q.kind === 'choice'}
			<ol class="opts" class:pics={pictures} class:one>
				{#each q.options as o, i (o.text)}
					<li>
						<button
							type="button"
							class:right={tried.includes(i) && i === q.answer}
							class:not={tried.includes(i) && i !== q.answer}
							class:hint={learn && !solved && i === q.answer}
							aria-pressed={tried.includes(i)}
							onclick={() => pick(i)}
						>
							{#if o.shot}<span class="oart"><ShotArt shot={o.shot} /></span>{/if}
							<span class="k" aria-hidden="true">{i + 1}</span>
							<span class="o">{o.text}</span>
							{#if tried.includes(i) && i === q.answer}
								<span class="mark"><Icon name="check" size={16} /> Yes</span>
							{:else if tried.includes(i)}
								<span class="mark">Not this one</span>
							{:else if learn && i === q.answer}
								<span class="mark"><Icon name="bulb" size={16} /> This one</span>
							{/if}
						</button>
					</li>
				{/each}
			</ol>
		{:else}
			<ol class="order">
				{#each order as s, i (s)}
					<li class:ok={orderOk}>
						<span class="k" aria-hidden="true">{i + 1}</span>
						<span class="o">{s}</span>
						<IconButton
							icon="arrow-up"
							label="Move {s} up"
							disabled={solved || i === 0}
							onclick={() => shift(i, i - 1)}
						/>
						<IconButton
							icon="arrow-down"
							label="Move {s} down"
							disabled={solved || i === order.length - 1}
							onclick={() => shift(i, i + 1)}
						/>
					</li>
				{/each}
			</ol>
			{#if learn && !solved}
				<p class="hintline"><Icon name="bulb" size={16} /> Start with: {q.steps[0]}.</p>
			{/if}
			{#if !solved}<Button variant="secondary" onclick={check}>Check the order</Button>{/if}
		{/if}

		<div aria-live="polite" class="said">
			{#if solved}
				<p in:appear>{q.why}</p>
			{:else if q.kind === 'choice' && tried.length}
				<p>Not that one this time. Have another look and try again.</p>
			{:else if said}
				<p>{said}</p>
			{/if}
		</div>
		<div class="row">
			{#if solved}
				<Button iconEnd="arrow-right" onclick={next}>
					{at + 1 >= questions.length ? (learn ? 'Start over' : 'See result') : 'Next one'}
				</Button>
			{/if}
		</div>
	</div>
{/if}

<style>
	.pd {
		display: grid;
		gap: var(--s-3);
		min-height: 22rem;
		align-content: start;
	}
	p {
		margin: 0;
	}
	.tally {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border: 2px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	.tally :global(.lamp) {
		min-height: 44px;
		padding: var(--s-1) var(--s-4);
		font-size: var(--t-md);
	}
	.tw {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.art {
		max-width: 22rem;
		width: 100%;
	}
	.top {
		display: flex;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.prompt {
		display: flex;
		gap: var(--s-2);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.prompt :global(svg) {
		flex: none;
		margin-top: var(--s-1);
	}
	.count {
		font-size: var(--t-sm);
		color: var(--ink3);
		white-space: nowrap;
	}
	ol {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.opts {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		grid-auto-rows: 1fr;
	}
	.opts.one {
		grid-template-columns: minmax(0, 1fr);
		grid-auto-rows: auto;
	}
	.opts.pics {
		grid-template-columns: minmax(0, 1fr);
	}
	@media (min-width: 480px) {
		.opts.pics {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	.opts li {
		display: grid;
	}
	.opts button {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-content: center;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: 4.5rem;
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
	.opts.one button {
		min-height: max(44px, var(--btn-h));
	}
	.opts button:active {
		transform: scale(0.99);
	}
	.oart {
		grid-column: 1 / -1;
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
	.order {
		gap: var(--s-2);
	}
	.order li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-3);
		border: 2px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
	}
	.order li.ok {
		border-color: var(--game-sky);
	}
	.k {
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		background: var(--sf2);
		font-weight: var(--w-bold);
		font-size: var(--t-sm);
	}
	.opts .k {
		grid-row: span 2;
	}
	.opts .oart + .k {
		grid-row: auto;
	}
	.o {
		font-weight: var(--w-semi);
	}
	.mark {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		grid-column: 2;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.hintline {
		display: flex;
		align-items: center;
		gap: var(--s-1h);
		font-size: var(--t-sm);
	}
	.said {
		min-height: 1.5em;
	}
	.row {
		display: flex;
		justify-content: center;
		min-height: var(--btn-h);
	}
	@media (prefers-reduced-motion: reduce) {
		.opts button {
			transition: none;
		}
	}
</style>
