<script lang="ts">
	// The basic surface. `href` makes the whole card one link (keep only one link
	// inside). `job` adds a coloured top edge for that job; the job's name must still
	// appear in the card. `flush` drops the padding for cards holding lists or tables.
	//
	// Dashboard cards: pass `title` for the card header row (title, an inline `figure`
	// such as "12 open", and a `link` or `action` on the right, over a hairline). The
	// children then sit in the body below it, padded by `pad`. In a `.dash` grid the card
	// stretches to its row and the body takes the spare height.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import IconTile from './IconTile.svelte';
	import { page } from '$app/state';
	import { sem as lookup, semForTitle } from '#lib/semantics.js';
	import { changed } from '#lib/motion.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	type FigureTone = 'default' | 'ok' | 'warn' | 'bad' | 'sky';

	let {
		as = 'section',
		tour,
		href,
		pad = 'md',
		tone = 'default',
		job,
		sem,
		label,
		title,
		level = 2,
		titleId,
		figure,
		figureTone = 'default',
		link,
		action,
		class: extra = '',
		children
	}: {
		/** A `data-tour` key: what a tour step points at (#lib/tours). */
		tour?: string;
		as?: 'section' | 'article' | 'div' | 'li';
		href?: string;
		/** `line`: a headed card with nothing to show yet, its header plus one sentence. */
		pad?: 'md' | 'lg' | 'flush' | 'line';
		tone?: 'default' | 'tint' | 'sky' | 'warn';
		job?: Job;
		/** A key in #lib/semantics.ts: the header gets that icon tile and a tint of its hue. */
		sem?: string;
		/** Accessible name for a section card without its own heading. */
		label?: string;
		/** Card header title (a heading at `level`). */
		title?: string;
		level?: 2 | 3;
		titleId?: string;
		/** A short figure beside the title: "12 open", "this month". */
		figure?: string | number;
		figureTone?: FigureTone;
		/** A link on the right of the header ("View all"). */
		link?: { href: string; label: string };
		/** Or a control on the right of the header (a select, a button). */
		action?: Snippet;
		/** Extra classes, for grid spans: "s-8 m-12". */
		class?: string;
		children: Snippet;
	} = $props();

	const uid = $props.id();
	const hid = $derived(titleId ?? `card-${uid}`);
	// Every headed card has its icon tile: the named one, else one read from the title.
	const signed = $derived(/^\/(my|admin|wiki|welcome|worship)(\/|$)/.test(page.url.pathname));
	const tileSem = $derived(sem ?? (title ? semForTitle(title, page.url.pathname) : 'fallback'));
</script>

{#if href}
	<a
		{href}
		data-tour={tour}
		class="card link pad-{pad} tone-{tone} {extra}"
		class:job={!!job}
		style:--jobc={job ? `var(--${job}solid)` : undefined}
	>
		{@render children()}
	</a>
{:else if title}
	<svelte:element
		this={as}
		data-tour={tour}
		class="card headed tone-{tone} {extra}"
		class:line={pad === 'line'}
		class:job={!!job}
		style:--jobc={job ? `var(--${job}solid)` : undefined}
		aria-labelledby={hid}
	>
		<header class="ch" class:tinted={signed} data-hue={signed ? lookup(tileSem).hue : undefined}>
			{#if signed}<IconTile sem={tileSem} size="sm" />{/if}
			<svelte:element this={`h${level}`} class="ch-title" id={hid}>
				{title}
				{#if figure !== undefined && figure !== ''}
					<span class="ch-fig fig-{figureTone}" use:changed>{figure}</span>
				{/if}
			</svelte:element>
			{#if link}
				<a class="ch-link" href={link.href}>
					{link.label}<span class="ch-chev"><Icon name="chevron" size={18} /></span>
				</a>
			{:else if action}
				<div class="ch-action">{@render action()}</div>
			{/if}
		</header>
		<div class="body pad-{pad}">
			{@render children()}
		</div>
	</svelte:element>
{:else}
	<svelte:element
		this={as}
		class="card pad-{pad} tone-{tone} {extra}"
		class:job={!!job}
		style:--jobc={job ? `var(--${job}solid)` : undefined}
		aria-label={label}
		data-tour={tour}
	>
		{@render children()}
	</svelte:element>
{/if}

<style>
	.card {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
		color: var(--ink);
		overflow: hidden;
	}
	.pad-md {
		padding: var(--card-pad);
	}
	.pad-lg {
		padding: var(--s-5) var(--card-pad);
	}
	.pad-flush {
		padding: 0;
		gap: 0;
	}
	@media (min-width: 1024px) {
		.pad-lg {
			padding: var(--s-6);
		}
	}

	/* Header row: title, inline figure, a control on the right, a hairline under. */
	.headed {
		gap: 0;
	}
	.ch {
		display: flex;
		align-items: center;
		justify-content: space-between;
		/* The link or control stays on the title's row, on phones too (Asana, Monarch);
		   the title wraps inside its own box instead. */
		gap: var(--s-2) var(--s-4);
		/* The same height with or without a link or button in it, in both text sizes. */
		min-height: max(3.25rem, calc(var(--btn-h) + var(--s-2)));
		/* 3px, so a 44px link plus the hairline still fits inside the minimum. */
		padding: 3px var(--card-pad);
		border-bottom: 1px solid var(--ln);
	}
	.ch.tinted {
		justify-content: flex-start;
		gap: var(--s-2) var(--s-3);
		background: color-mix(in srgb, var(--huebg) 70%, transparent);
		border-bottom-color: color-mix(in srgb, var(--hue) 28%, var(--ln));
	}
	.ch-title {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 0 var(--s-3);
		flex: 1 1 auto;
		min-width: 0;
		font-size: var(--t-md);
		font-weight: 650;
		line-height: 1.3;
		color: var(--ink);
	}
	.ch-fig {
		font-size: var(--t-base);
		font-weight: 500;
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
	.fig-ok {
		color: var(--ok);
		font-weight: 700;
	}
	.fig-warn {
		color: var(--warn);
		font-weight: 700;
	}
	.fig-bad {
		color: var(--bad);
		font-weight: 700;
	}
	.fig-sky {
		color: var(--acc);
		font-weight: 700;
	}
	.ch-link {
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		gap: 2px;
		min-height: var(--tap);
		margin-right: calc(-1 * var(--s-2));
		padding: 0 var(--s-2) 0 var(--s-3);
		border-radius: var(--r-sm);
		font-size: var(--t-sm);
		font-weight: 700;
		white-space: nowrap;
		text-decoration: none;
		transition: background-color var(--dur-2) var(--press);
	}
	@media (hover: hover) {
		.ch-link:hover {
			background: var(--sf2);
			text-decoration: underline;
		}
		.ch-link:hover .ch-chev {
			transform: translateX(2px);
		}
	}
	.ch-chev {
		display: flex;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.ch-action {
		flex-shrink: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.body {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.body.pad-md,
	.body.pad-lg {
		padding: var(--s-5);
	}
	.body.pad-line {
		flex: 0 0 auto;
		padding: var(--s-3) var(--card-pad);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	@media (min-width: 1024px) {
		.body.pad-lg {
			padding: var(--s-6);
		}
	}

	.tone-tint {
		background: var(--sf2);
		box-shadow: none;
	}
	.tone-sky {
		background: var(--lead);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sky) 30%, transparent);
	}
	.tone-sky .ch {
		border-color: color-mix(in srgb, var(--sky) 25%, transparent);
	}
	.tone-warn {
		background: var(--warnbg);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--warn) 30%, transparent);
	}
	.job::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: 5px;
		background: var(--jobc);
	}
	.link {
		text-decoration: none;
		transition:
			box-shadow var(--dur-2) var(--press),
			transform var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.link:hover {
			box-shadow: var(--e-2);
			transform: translateY(var(--lift));
		}
	}
	.link:active {
		transform: scale(0.985);
	}
</style>
