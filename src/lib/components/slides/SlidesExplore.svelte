<script lang="ts">
	// The slides trainer, Explore (DESIGN.md "Slides trainer"): the practice screen with one region
	// or action lit at a time, its plain name, what it does, when you use it on a Sunday and, where
	// honest, when to leave it alone. The list of parts is the keyboard and screen-reader path
	// (arrow keys, Home and End). The screen itself keeps working, so a learner can press things.
	import Icon from '../Icon.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import SlidesScreen from './SlidesScreen.svelte';
	import { EXPLORE_PARTS } from '#lib/content/slides-trainer.js';
	import { FOLLOW_PARTS } from '#lib/content/slides-trainer.js';
	import { startScreen, act } from '#lib/slides.js';

	let index = $state(0);
	const part = $derived(EXPLORE_PARTS[index]);
	// Open with the first song's verse live, so every region has something to show.
	let screen = $state(act(startScreen(FOLLOW_PARTS[0]), { type: 'pick', item: 2, slide: 0 }));

	function go(i: number) {
		index = (i + EXPLORE_PARTS.length) % EXPLORE_PARTS.length;
	}

	function listKey(e: KeyboardEvent) {
		const keys: Record<string, number> = {
			ArrowDown: index + 1,
			ArrowRight: index + 1,
			ArrowUp: index - 1,
			ArrowLeft: index - 1,
			Home: 0,
			End: EXPLORE_PARTS.length - 1
		};
		if (!(e.key in keys)) return;
		e.preventDefault();
		go(keys[e.key]);
		const list = e.currentTarget as HTMLElement;
		list.querySelectorAll<HTMLButtonElement>('button')[index]?.focus();
	}
</script>

<div class="explore">
	<div class="surface">
		<SlidesScreen bind:screen lit={part.key} />
	</div>

	<div class="side">
		<section class="detail" aria-labelledby="part-name">
			<p class="count">{index + 1} of {EXPLORE_PARTS.length}</p>
			<h2 id="part-name">{part.name}</h2>
			<p aria-live="polite" class="visually-hidden">{part.name}: {part.what}</p>
			<dl>
				<dt><Icon name="info" size={16} /> What it does</dt>
				<dd>{part.what}</dd>
				<dt><Icon name="calendar" size={16} /> On a Sunday</dt>
				<dd>{part.sunday}</dd>
				{#if part.keys}
					<dt><Icon name="slides" size={16} /> Key</dt>
					<dd>{part.keys}</dd>
				{/if}
				{#if part.careful}
					<dt class="careful"><Icon name="lock" size={16} /> Careful</dt>
					<dd class="careful">{part.careful}</dd>
				{/if}
			</dl>
			<div class="step">
				<Button variant="secondary" icon="arrow-left" onclick={() => go(index - 1)}>
					Previous
				</Button>
				<Button variant="secondary" iconEnd="arrow-right" onclick={() => go(index + 1)}>
					Next
				</Button>
			</div>
		</section>

		<nav aria-label="Parts of the slides screen">
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<ol class="parts" onkeydown={listKey}>
				{#each EXPLORE_PARTS as p, i (p.key)}
					<li>
						<button
							type="button"
							aria-current={i === index ? 'true' : undefined}
							tabindex={i === index ? 0 : -1}
							onclick={() => go(i)}
						>
							<span class="n">{i + 1}</span>
							{p.name}
						</button>
					</li>
				{/each}
			</ol>
		</nav>
	</div>
</div>

<style>
	.explore {
		display: grid;
		gap: var(--gutter);
	}
	@media (min-width: 1024px) {
		.explore {
			grid-template-columns: minmax(0, 2.2fr) minmax(18rem, 1fr);
			align-items: start;
		}
	}
	.side {
		display: grid;
		gap: var(--gutter);
	}
	.detail {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.count {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	h2 {
		margin: 0;
		font-size: var(--t-lg);
	}
	dl {
		display: grid;
		gap: var(--s-1);
		margin: 0;
	}
	dt {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	dd {
		margin: 0;
	}
	.careful {
		padding: var(--s-1) var(--s-2);
		background: var(--warnbg, var(--sf2));
		border-radius: var(--r-xs);
	}
	dt.careful {
		margin-bottom: calc(var(--s-1) * -1);
		border-radius: var(--r-xs) var(--r-xs) 0 0;
	}
	dd.careful {
		border-radius: 0 0 var(--r-xs) var(--r-xs);
	}
	.step {
		display: flex;
		justify-content: space-between;
		gap: var(--s-2);
		margin-top: var(--s-2);
	}
	.parts {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 12rem), 1fr));
		gap: var(--s-h);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.parts button {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		min-height: 44px;
		padding: var(--s-2) var(--s-3);
		border: 0;
		border-radius: var(--r-xs);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.parts button[aria-current] {
		background: var(--ppbg);
		font-weight: var(--w-bold);
		box-shadow: inset 4px 0 0 var(--pp);
	}
	.n {
		display: grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 50%;
		background: var(--sf2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
</style>
