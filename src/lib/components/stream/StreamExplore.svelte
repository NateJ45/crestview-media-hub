<script lang="ts">
	// The stream trainer's Explore (DESIGN.md "Stream trainer"): one region of the practice screen
	// lit at a time, its four lines, Previous and Next, and the list of regions, which is the
	// keyboard and screen-reader path (arrow keys move through it). A tap on a region picks it.
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import FarEnd from './FarEnd.svelte';
	import StreamScreen from './StreamScreen.svelte';
	import { REGIONS, type SetupId } from '#lib/content/stream-trainer.js';

	let { setup }: { setup: SetupId } = $props();

	const list = $derived(REGIONS[setup]);
	let index = $state(0);
	$effect.pre(() => {
		void setup;
		index = 0;
	});
	const reg = $derived(list[Math.min(index, list.length - 1)]);
	let buttons: HTMLButtonElement[] = $state([]);

	function go(i: number, focus = false) {
		index = (i + list.length) % list.length;
		if (focus) buttons[index]?.focus();
	}
	const pickKey = (key: string) => go(list.findIndex((r) => r.key === key));

	function keys(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowRight') go(index + 1, true);
		else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') go(index - 1, true);
		else if (e.key === 'Home') go(0, true);
		else if (e.key === 'End') go(list.length - 1, true);
		else return;
		e.preventDefault();
	}
</script>

<div class="explore">
	<div class="stage">
		<StreamScreen
			{setup}
			lit={reg.key === 'far-end' ? '' : reg.key}
			pick={pickKey}
			program={setup === 'trad' ? 'wide' : 'slides'}
			preview="pulpit"
			sending
		/>
		<FarEnd
			state="live"
			scene={setup === 'trad' ? 'wide' : 'slides'}
			lit={reg.key === 'far-end'}
			dim={reg.key !== 'far-end'}
			pick={() => pickKey('far-end')}
		/>
	</div>

	<div class="side">
		<section class="about" aria-live="polite" aria-labelledby="st-name">
			<p class="count">{index + 1} of {list.length}</p>
			<h2 id="st-name">{reg.name}</h2>
			<p><strong>What it does.</strong> {reg.what}</p>
			<p><strong>On a Sunday.</strong> {reg.sunday}</p>
			{#if reg.leave}<p class="leave"><Icon name="info" size={16} /> {reg.leave}</p>{/if}
			<div class="nav">
				<Button variant="secondary" icon="arrow-left" onclick={() => go(index - 1)}>
					Previous
				</Button>
				<Button variant="secondary" iconEnd="arrow-right" onclick={() => go(index + 1)}>
					Next
				</Button>
			</div>
		</section>

		<nav aria-label="Parts of the practice screen">
			<ol class="list">
				{#each list as r, i (r.key)}
					<li>
						<button
							bind:this={buttons[i]}
							type="button"
							aria-current={i === index ? 'true' : undefined}
							tabindex={i === index ? 0 : -1}
							onclick={() => go(i)}
							onkeydown={keys}
						>
							<span class="n">{i + 1}</span>
							{r.name}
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
	.stage {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.side {
		display: grid;
		gap: var(--gutter);
		align-content: start;
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.explore {
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem);
		}
	}
	.about {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.about p,
	.about h2 {
		margin: 0;
	}
	h2 {
		font-size: var(--t-lg);
	}
	.count {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.leave {
		display: flex;
		gap: var(--s-1h);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.leave :global(svg) {
		flex: none;
		margin-top: var(--s-1);
	}
	.nav {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.list {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.list button {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--row-h, 44px);
		padding: var(--s-1h) var(--s-3);
		border: 1px solid transparent;
		border-radius: var(--r-sm);
		background: none;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.list button:hover {
		background: var(--sf2);
	}
	.list button[aria-current] {
		border-color: var(--game-gold);
		background: var(--sf2);
		font-weight: var(--w-bold);
	}
	.n {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.6rem;
		height: 1.6rem;
		border-radius: 50%;
		background: var(--sf2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
</style>
