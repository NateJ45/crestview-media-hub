<script lang="ts">
	// The "come and try it" band at the foot of an inner page: full bleed navy, a big headline
	// (lines rise), the facts as numbered columns and one clear next step. `primary` false
	// makes the button an outline on a page whose own primary action sits higher up. An
	// optional `marquee` drifts a short phrase across the top of the band.
	import { Button } from '#lib/components/ui/index.js';
	import { coordinatorList, joinFacts, tryHref } from '#lib/content/involved.js';
	import { lineReveal } from './page-motion.js';
	import Marquee from './Marquee.svelte';

	let {
		title = 'Come and try a Sunday',
		lede = 'Nobody starts knowing how. You sit beside someone who does, and see if you like it.',
		primary = true,
		id = 'join-h',
		facts = joinFacts.map((f) => ({ title: f.label, text: f.text })),
		button = { label: 'Try a Sunday', href: tryHref },
		ask = `Questions first? Find ${coordinatorList()} after any service.`,
		marquee = ''
	}: {
		title?: string;
		lede?: string;
		primary?: boolean;
		id?: string;
		/** The three facts; a cta block passes its own (default: joinFacts). */
		facts?: { title: string; text: string }[];
		button?: { label: string; href: string };
		ask?: string;
		/** A short phrase that drifts across the band; empty = none. */
		marquee?: string;
	} = $props();
</script>

<section class="band" aria-labelledby={id}>
	{#if marquee}<Marquee text={marquee} />{/if}
	<div class="in">
		<div class="head">
			<h2 {id} use:lineReveal>{title}</h2>
			<p class="lede">{lede}</p>
		</div>
		<dl class="facts">
			{#each facts as f, i (f.title)}
				<div class="fact">
					<span class="n" aria-hidden="true">{i + 1}</span>
					<dt>{f.title}</dt>
					<dd>{f.text}</dd>
				</div>
			{/each}
		</dl>
		<div class="act" class:ghost={!primary}>
			<Button href={button.href} size="lg" iconEnd="arrow-right">{button.label}</Button>
			{#if ask}<p class="ask">{ask}</p>{/if}
		</div>
	</div>
</section>

<style>
	.band {
		width: 100%;
		background: var(--chrome);
		color: var(--side-ink-strong);
		margin-bottom: var(--s-12);
	}
	.in {
		display: grid;
		gap: var(--s-10);
		width: 100%;
		max-width: var(--public-max);
		margin-inline: auto;
		padding: var(--s-12) var(--public-pad);
	}
	.head {
		display: grid;
		gap: var(--s-4);
		max-width: 56rem;
	}
	h2 {
		font-family: var(--serif);
		font-weight: 600;
		font-size: clamp(2.5rem, 7.5vw, 5.75rem);
		line-height: 1.06;
		letter-spacing: -0.02em;
		text-wrap: balance;
		overflow-wrap: break-word;
	}
	.lede {
		max-width: 38rem;
		font-size: clamp(1.1875rem, 1.6vw, 1.5rem);
		line-height: 1.45;
		color: var(--side-ink);
	}
	.facts {
		display: grid;
		margin: 0;
	}
	.fact {
		display: grid;
		gap: var(--s-2);
		align-content: start;
		padding-block: var(--s-5);
		border-top: 1px solid var(--side-line);
	}
	.n {
		font-family: var(--serif);
		font-size: clamp(2.5rem, 4vw, 3.5rem);
		line-height: 1;
		color: var(--side-label);
	}
	dt {
		font-weight: 700;
		font-size: var(--t-md);
		color: var(--side-ink-strong);
	}
	dd {
		margin: 0;
		line-height: 1.5;
		color: var(--side-ink);
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-5);
	}
	/* White on the navy band; an outline when the page's own main action is higher up. */
	.act :global(.btn) {
		background: #ffffff;
		color: #032868;
		box-shadow: none;
	}
	.ghost :global(.btn) {
		background: transparent;
		color: var(--side-ink-strong);
		box-shadow: inset 0 0 0 2px var(--side-ink-strong);
	}
	.act :global(.btn:focus-visible) {
		outline-color: var(--side-ink-strong);
	}
	.ask {
		color: var(--side-ink);
	}
	/* Hover or focus anywhere in the band holds the drifting words still. */
	.band:hover :global(.track),
	.band:focus-within :global(.track) {
		animation-play-state: paused;
	}
	@media (min-width: 1024px) {
		.in {
			gap: var(--s-12);
			padding-block: var(--s-16);
		}
		.facts {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--s-8);
		}
	}
</style>
