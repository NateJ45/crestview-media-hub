<script lang="ts">
	// One process with a sticky heading (round 2, after the "how we work" accordion cards in the
	// UI catalogue): from 1024px the heading, its line and a "02 of 05" counter stay put on the
	// left while numbered step cards roll by on the right. The card in the middle of the screen
	// lights up; every card's words are always there, so nothing hides
	// behind a hover or a tap. Below 1024px the heading sits on top and the cards still light as
	// they pass. Lit is the page's card colour with an ink ring and a sky numeral (not navy: a
	// navy card reads as a panel of its own). No script: plain cards. Reduced motion: the light
	// changes with no fade.
	import { onMount } from 'svelte';
	import type { StepsBlock } from '#lib/blocks/types.js';

	let { block }: { block: StepsBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const pad = (n: number) => String(n).padStart(2, '0');

	let list = $state<HTMLOListElement>();
	let on = $state(-1);

	onMount(() => {
		if (!list || !('IntersectionObserver' in window)) return;
		const cards = [...list.children] as HTMLElement[];
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					if (e.isIntersecting) on = cards.indexOf(e.target as HTMLElement);
				}
			},
			// A thin band across the middle of the screen: the card crossing it is the lit one.
			{ rootMargin: '-45% 0px -45% 0px' }
		);
		cards.forEach((c) => io.observe(c));
		return () => io.disconnect();
	});
</script>

<section class="process" id={block.id} aria-labelledby={headId}>
	<div class="head">
		<h2 id={headId} class="pub-display-2">{block.title ?? ''}</h2>
		{#if block.note}<p class="lede">{block.note}</p>{/if}
		<p class="count" aria-hidden="true">
			<span class="now">{pad(Math.max(on, 0) + 1)}</span>
			<span class="of">of {pad(block.items.length)}</span>
		</p>
		<span class="bar" aria-hidden="true">
			<span style:transform="scaleX({(Math.max(on, 0) + 1) / Math.max(block.items.length, 1)})"
			></span>
		</span>
	</div>
	<ol bind:this={list}>
		{#each block.items as s, i (i)}
			<li class="card" class:on={on === i}>
				<span class="n" aria-hidden="true">{pad(i + 1)}</span>
				<h3 class="pub-title">{s.title}</h3>
				<p>{s.text}</p>
			</li>
		{/each}
	</ol>
</section>

<style>
	.process {
		scroll-margin-top: var(--pub-anchor);
		display: grid;
		gap: var(--pub-stack-2);
	}
	.head {
		display: grid;
		gap: var(--pub-stack-1);
		align-content: start;
	}
	.lede {
		max-width: 30rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
		text-wrap: pretty;
	}
	/* The counter and its bar only make sense beside the cards (wide screens). */
	.count,
	.bar {
		display: none;
	}
	ol {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
		counter-reset: none;
	}
	.card {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: var(--s-4);
		row-gap: var(--s-2);
		align-items: baseline;
		padding: var(--pub-card-pad);
		border-radius: var(--r-lg);
		background: var(--pub-tint);
		color: var(--pub-ink);
		transition:
			background-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	.n {
		grid-row: span 2;
		font-family: var(--sans);
		font-size: var(--t-2xl);
		font-weight: var(--w-regular);
		line-height: var(--lh-none);
		letter-spacing: var(--track-tight);
		font-variant-numeric: tabular-nums;
		color: var(--pub-quiet);
		transition: color var(--dur-2) var(--ease-out);
	}
	.card h3 {
		margin: 0;
	}
	.card p {
		grid-column: 2;
		max-width: 40rem;
		line-height: var(--lh-body);
		color: var(--ink2);
		transition: color var(--dur-2) var(--ease-out);
	}
	.card.on {
		background: var(--sf);
		box-shadow: inset 0 0 0 2px var(--pub-ink); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
	}
	.card.on .n {
		color: var(--pub-accent);
	}

	@media (min-width: 1024px) {
		.process {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			gap: var(--pub-stack-3);
			align-items: start;
		}
		.head {
			position: sticky;
			top: calc(var(--topline-h) + var(--pub-stack-2));
		}
		.count {
			display: flex;
			align-items: baseline;
			gap: var(--s-2);
			margin-top: var(--pub-stack-2);
			font-variant-numeric: tabular-nums;
		}
		.now {
			font-size: var(--t-display);
			line-height: var(--lh-none);
			letter-spacing: var(--track-tight);
		}
		.of {
			color: var(--pub-quiet);
		}
		.bar {
			display: block;
			width: min(100%, 16rem);
			height: 2px;
			background: var(--pub-rule);
			overflow: hidden;
		}
		.bar span {
			display: block;
			height: 100%;
			background: var(--pub-ink);
			transform-origin: left;
			transition: transform var(--dur-3, 320ms) var(--ease-out);
		}
		.card {
			min-height: 10rem;
			align-content: start;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.card,
		.n,
		.card p,
		.bar span {
			transition: none;
		}
	}
</style>
