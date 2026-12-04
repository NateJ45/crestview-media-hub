<script lang="ts">
	// One tile of a `Bento`: a small caption (its word), ONE thing shown big (a number with its
	// unit, or whatever the children draw: a ring, medallions, the next step), and at most a line
	// of words under it. No header band. `surface`: `raised` is a normal tile; `lead` is the one
	// lifted tile on a screen (a wash of `wash`, a job, else the lead sky); `inset` sits inside a
	// card (a hairline, no shadow), so a card never holds a card. With `href` the whole tile is one
	// link (rises on hover, sinks on press, visible focus); keep other links out of it.
	import type { Snippet } from 'svelte';
	import { countUp } from '#lib/motion.js';

	let {
		area,
		href,
		surface = 'raised',
		wash,
		tour,
		label,
		level,
		value,
		unit,
		hint,
		row = false,
		class: extra = '',
		children
	}: {
		/** The letter the `Bento` layout gives this tile (a is the lead). */
		area: 'a' | 'b' | 'c' | 'd';
		href?: string;
		surface?: 'raised' | 'lead' | 'inset';
		/** A job (`sound`...) whose soft background washes the lead tile; none is the lead sky. */
		wash?: string;
		/** A `data-tour` key. */
		tour?: string;
		/** The tile's caption. */
		label?: string;
		/** Make the caption a heading of this level (the lead tile, so the page keeps its outline). */
		level?: 2 | 3;
		/** The big number (a whole number counts up once). */
		value?: string | number;
		/** The word that belongs to the number: "Sundays". */
		unit?: string;
		hint?: string;
		/** Lay the contents out side by side (a ring beside its words) instead of stacked. */
		row?: boolean;
		class?: string;
		children?: Snippet;
	} = $props();

	const JOBS = ['sound', 'pp', 'stream', 'cam', 'photo', 'video'];
	const washBg = $derived(wash && JOBS.includes(wash) ? `var(--${wash}bg)` : undefined);
</script>

<svelte:element
	this={href ? 'a' : 'div'}
	{href}
	data-tour={tour}
	class="tile s-{surface} {extra}"
	class:link={!!href}
	class:row
	class:washed={surface === 'lead' && !!washBg}
	style:grid-area={area}
	style:--washbg={washBg}
>
	{#if label}<svelte:element this={level ? `h${level}` : 'p'} class="cap">
			{label}
		</svelte:element>{/if}
	{#if value !== undefined && value !== ''}
		<p class="num">
			<span class="n readout" use:countUp>{value}</span>
			{#if unit}<span class="u">{unit}</span>{/if}
		</p>
	{/if}
	{#if children}{@render children()}{/if}
	{#if hint}<p class="hint">{hint}</p>{/if}
</svelte:element>

<style>
	.tile {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-4);
		border-radius: var(--r-lg);
		color: var(--ink);
		text-decoration: none;
		overflow: hidden;
	}
	@media (min-width: 1024px) {
		.tile {
			padding: var(--s-5);
		}
	}
	.row {
		flex-direction: row;
		align-items: center;
		gap: var(--s-4);
	}
	.s-raised {
		background: var(--sf);
		--rest: var(--elev-raised);
		--up: var(--elev-lifted);
		box-shadow: var(--rest);
	}
	.s-lead {
		background: var(--lead);
		--rest: var(--elev-lifted);
		--up: var(--elev-lifted);
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			var(--rest),
			inset 0 0 0 1px color-mix(in srgb, var(--sky) 30%, transparent);
		padding: var(--s-5);
	}
	@media (min-width: 1024px) {
		.s-lead {
			padding: var(--s-6);
		}
	}
	.s-lead.washed {
		background:
			linear-gradient(
				color-mix(in srgb, var(--washbg) var(--wash-k), transparent),
				color-mix(in srgb, var(--washbg) var(--wash-k), transparent)
			),
			var(--lead);
	}
	.s-inset {
		background: var(--sf2);
		--rest: var(--elev-flat);
		--up: var(--elev-raised);
		box-shadow: var(--rest);
	}
	/* Inside a card the tiles are tighter, the numbers a step smaller. */
	.s-inset,
	.s-inset.row {
		padding: var(--s-3) var(--s-4);
	}
	.s-inset .n {
		font-size: calc(var(--t-2xl) * 1.2);
	}
	/* The three year tiles are equal thirds: a number and its unit stay on one line ("1 job"). */
	.s-inset .num {
		flex-wrap: nowrap;
		gap: 0 var(--s-1);
	}
	.s-inset .u {
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	.link {
		transition:
			box-shadow var(--dur-2) var(--press),
			transform var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.link:hover {
			box-shadow: var(--up);
			transform: translateY(var(--lift));
		}
	}
	.link:active {
		box-shadow: var(--rest);
		transform: translateY(0) scale(0.985);
	}
	.link:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.cap {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
		line-height: var(--lh-head);
	}
	.num {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-2);
		line-height: var(--lh-none);
	}
	.n {
		font-size: calc(var(--t-2xl) * 1.45);
		font-weight: var(--w-bold);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	.u {
		font-size: var(--t-base);
		color: var(--ink2);
	}
	.hint {
		margin: auto 0 0;
		font-size: var(--t-sm);
		color: var(--ink2);
		line-height: var(--lh-snug);
	}
</style>
