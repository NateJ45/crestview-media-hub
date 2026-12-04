<script lang="ts">
	import { page } from '$app/state';
	// The "come and try it" panel at the foot of an inner page: one inset rounded navy panel (the same
	// ending as the closing form, so every page ends alike), a big headline
	// (lines rise), the facts as numbered columns and one clear next step. `primary` false
	// makes the button an outline on a page whose own primary action sits higher up. An
	// optional `marquee` drifts a short phrase across the top of the band.
	import Button from '#lib/components/ui/Button.svelte';
	import { coordinatorList, joinFacts, tryHref } from '#lib/content/involved.js';
	import { lineReveal } from './page-motion.js';
	import { panelSettle } from './panel-settle.js';
	import Marquee from './Marquee.svelte';

	let {
		title = 'Come and try a Sunday',
		lede = 'Nobody starts knowing how. You sit beside someone who does, and see if you like it.',
		primary = true,
		id = 'join-h',
		anchor = undefined,
		facts = joinFacts.map((f) => ({ title: f.label, text: f.text })),
		button = { label: 'Try a Sunday', href: tryHref },
		ask = `Questions first? Find ${coordinatorList(page.data.coordinators)} after any service.`,
		marquee = ''
	}: {
		title?: string;
		lede?: string;
		primary?: boolean;
		id?: string;
		/** The band's own id (a cta block's id), so the Dock and #links can reach it. */
		anchor?: string;
		/** The three facts; a cta block passes its own (default: joinFacts). */
		facts?: { title: string; text: string }[];
		button?: { label: string; href: string };
		ask?: string;
		/** A short phrase that drifts across the band; empty = none. */
		marquee?: string;
	} = $props();
</script>

<section class="band" id={anchor} aria-labelledby={id}>
	<div class="panel" use:panelSettle>
		{#if marquee}<Marquee text={marquee} />{/if}
		<div class="in">
			<div class="head">
				<h2 {id} class="pub-display-2" use:lineReveal>{title}</h2>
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
	</div>
</section>

<style>
	/* The section only insets the panel by the page gutter; no light strip is left under it (the
	   footer is on the page colour and takes its own space). */
	.band {
		width: 100%;
		padding: 0 var(--pub-panel-inset) var(--pub-panel-inset);
	}
	.panel {
		overflow: clip;
		border-radius: var(--r-xl);
		background: var(--pub-stage);
		color: var(--side-ink-strong);
		transition: background-color var(--dur-2) var(--press);
	}
	@media (hover: hover) {
		.panel:hover {
			background: color-mix(in srgb, var(--pub-stage) 93%, var(--pub-on-stage));
		}
	}
	.panel:focus-within {
		background: color-mix(in srgb, var(--pub-stage) 93%, var(--pub-on-stage));
	}
	.in {
		display: grid;
		gap: var(--pub-stack-2);
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding: var(--pub-section) var(--pub-panel-pad) max(var(--pub-section), var(--dock-clear));
	}
	.head {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 56rem;
	}
	h2 {
		overflow-wrap: break-word;
	}
	.lede {
		max-width: 38rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		letter-spacing: var(--track-head);
		text-wrap: pretty;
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
		font-family: var(--sans);
		font-size: var(--t-display);
		font-weight: var(--w-medium);
		line-height: var(--lh-none);
		letter-spacing: var(--track-tight);
		font-variant-numeric: tabular-nums;
		color: var(--side-label);
	}
	dt {
		font-weight: var(--w-medium);
		font-size: var(--t-lg);
		letter-spacing: var(--track-tight);
		color: var(--side-ink-strong);
	}
	dd {
		margin: 0;
		letter-spacing: var(--track-head);
		text-wrap: pretty;
		line-height: var(--lh-body);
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
		background: var(--white);
		color: var(--chrome);
		box-shadow: none;
	}
	.ghost :global(.btn) {
		background: transparent;
		color: var(--side-ink-strong);
		box-shadow: inset 0 0 0 2px var(--side-ink-strong); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
	}
	.act :global(.btn:focus-visible) {
		outline-color: var(--side-ink-strong);
	}
	.ask {
		color: var(--side-ink);
	}
	/* Hover or focus anywhere in the band holds the drifting words still. */
	.panel:hover :global(.track),
	.panel:focus-within :global(.track) {
		animation-play-state: paused;
	}
	@media (min-width: 640px) {
		.panel {
			border-radius: var(--r-xl);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.panel {
			transition: none;
		}
	}
	@media (min-width: 1024px) {
		.in {
			gap: var(--pub-stack-3);
		}
		.facts {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--s-8);
		}
	}
</style>
