<script lang="ts">
	// "Signal path": put the stages in order. Drag a stage (mouse or finger) or use its arrow
	// buttons, then check. No clock. Learn mode shows what each stage does.
	import { untrack } from 'svelte';
	import Icon from '../Icon.svelte';
	import { Button, IconButton } from '../ui/index.js';
	import {
		inPlace,
		move,
		PATHS,
		scorePaths,
		startOrder,
		type Stage
	} from '#lib/practice/signal-path.js';
	import { appear, listFlip } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';

	let {
		learn,
		round,
		finish
	}: { learn: boolean; round: number; finish: (score: number, notes?: string[]) => void } =
		$props();

	let at = $state(0);
	const path = $derived(PATHS[at % PATHS.length]);
	const shuffled = () => startOrder(path, round * 31 + at + 11);
	// The first list is there from the first paint: an effect does not run on the server.
	let order = $state<Stage[]>(untrack(shuffled));
	$effect.pre(() => {
		order = shuffled();
	});
	let marks = $state<boolean[] | null>(null);
	let checks = 0;
	let counts: number[] = [];
	let dragging = $state<string | null>(null);
	let said = $state('');
	const solved = $derived(!!marks && marks.every(Boolean));

	function shift(from: number, to: number) {
		if (solved || to < 0 || to >= order.length || from === to) return;
		const name = order[from].name;
		order = move(order, from, to);
		marks = null;
		said = `${name} is now ${to + 1} of ${order.length}.`;
	}

	function check() {
		checks += 1;
		marks = inPlace(path, order);
		playSound('tick');
		if (marks.every(Boolean)) counts = [...counts, checks];
	}

	function next() {
		if (at + 1 >= PATHS.length) {
			if (!learn) {
				const s = scorePaths(counts);
				return finish(s.score, [
					`${counts.filter((c) => c === 1).length} of ${counts.length} right on the first check.`
				]);
			}
			at = 0;
		} else at += 1;
		marks = null;
		checks = 0;
		said = '';
	}

	// Pointer drag from the grip: the stage under the pointer swaps places.
	function grab(e: PointerEvent, id: string) {
		if (solved) return;
		e.preventDefault();
		dragging = id;
		const over = (ev: PointerEvent) => {
			const li = document
				.elementFromPoint(ev.clientX, ev.clientY)
				?.closest<HTMLElement>('[data-stage]');
			if (!li) return;
			const from = order.findIndex((s) => s.id === id);
			const to = order.findIndex((s) => s.id === li.dataset.stage);
			if (to >= 0) shift(from, to);
		};
		const end = () => {
			dragging = null;
			window.removeEventListener('pointermove', over);
			window.removeEventListener('pointerup', end);
			window.removeEventListener('pointercancel', end);
		};
		window.addEventListener('pointermove', over);
		window.addEventListener('pointerup', end);
		window.addEventListener('pointercancel', end);
	}
</script>

<div class="path">
	<div class="top">
		<p><strong>{path.title}</strong> ({path.job}). First stage at the top.</p>
		<span class="count">{at + 1} of {PATHS.length}</span>
	</div>

	<ol>
		{#each order as s, i (s.id)}
			<li
				data-stage={s.id}
				animate:listFlip
				class:dragging={dragging === s.id}
				class:ok={marks?.[i]}
				class:off={marks && !marks[i]}
			>
				<!-- The grip is for pointers only; the arrow buttons do the same by keyboard. -->
				<span class="grip" aria-hidden="true" onpointerdown={(e) => grab(e, s.id)}>
					<Icon name="menu" size={18} />
				</span>
				<span class="n">{i + 1}</span>
				<span class="words">
					<strong>{s.name}</strong>
					{#if learn || solved}<small>{s.does}</small>{/if}
				</span>
				{#if marks}
					<span class="mark">
						<Icon name={marks[i] ? 'check' : 'info'} size={14} />
						{marks[i] ? 'In place' : 'Move it'}
					</span>
				{/if}
				<span class="moves">
					<IconButton
						icon="arrow-up"
						label="Move {s.name} up"
						disabled={i === 0 || solved}
						onclick={() => shift(i, i - 1)}
					/>
					<IconButton
						icon="arrow-down"
						label="Move {s.name} down"
						disabled={i === order.length - 1 || solved}
						onclick={() => shift(i, i + 1)}
					/>
				</span>
			</li>
		{/each}
	</ol>
	<p class="visually-hidden" aria-live="polite">{said}</p>

	{#if marks && !solved}
		<p class="said" role="status">
			{marks.filter(Boolean).length} of {marks.length} in place. Move the others and check again.
		</p>
	{:else if solved}
		<p class="good" role="status" in:appear>
			<Icon name="check" size={18} /> That is the whole path, in order.
		</p>
	{/if}

	<div class="row">
		{#if solved}
			<Button iconEnd="arrow-right" onclick={next}>
				{at + 1 >= PATHS.length ? (learn ? 'Start over' : 'See result') : 'Next path'}
			</Button>
		{:else}
			<Button icon="check" onclick={check}>Check order</Button>
			{#if learn}
				<Button variant="secondary" onclick={() => (order = [...path.stages])}>Show me</Button>
			{/if}
		{/if}
	</div>
</div>

<style>
	.path {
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
		align-items: baseline;
		gap: var(--s-3);
	}
	.count {
		font-size: var(--t-sm);
		color: var(--ink3);
		white-space: nowrap;
	}
	ol {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: auto 1.6rem minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--s-2);
		min-height: 3.5rem;
		padding: var(--s-1) var(--s-2);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		transition:
			border-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-1) var(--ease-out);
	}
	li.dragging {
		border-color: var(--acc);
		--own-shadow: 0 6px 16px rgba(2, 16, 40, 0.18);
		box-shadow: var(--own-shadow);
	}
	li.ok {
		border-color: var(--game-sky);
	}
	li.off {
		border-color: var(--warn);
		border-style: dashed;
	}
	.grip {
		display: grid;
		place-items: center;
		width: 2rem;
		min-height: var(--tap);
		color: var(--ink3);
		cursor: grab;
		touch-action: none;
	}
	.n {
		font-weight: var(--w-bold);
		text-align: center;
		font-variant-numeric: tabular-nums;
		color: var(--ink3);
	}
	.words {
		display: grid;
		min-width: 0;
	}
	small {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.mark {
		grid-column: 4;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--warn);
		white-space: nowrap;
	}
	li.ok .mark {
		color: var(--game-sky);
	}
	.moves {
		grid-column: 5;
		display: flex;
		gap: var(--s-1);
	}
	@media (max-width: 479.98px) {
		li {
			grid-template-columns: auto 1rem minmax(0, 1fr) auto;
			column-gap: var(--s-1);
		}
		.grip {
			width: 1.5rem;
		}
		.mark {
			grid-column: 3;
			grid-row: 2;
		}
		.moves {
			grid-column: 4;
			grid-row: 1 / span 2;
		}
	}
	.said {
		color: var(--warn);
		font-weight: var(--w-semi);
	}
	.good {
		display: flex;
		justify-content: center;
		gap: var(--s-2);
		font-weight: var(--w-bold);
	}
	.row {
		display: flex;
		justify-content: center;
		gap: var(--s-3);
	}
</style>
