<script lang="ts">
	// The basic surface. `href` makes the whole card one link (keep only one link
	// inside). `elevation` is the depth level (app.css "Elevation"): raised is a normal card, lifted
	// is the ONE lead element on a screen, flat is a quiet card (tone tint defaults to it); a
	// card with an `href` rises one level on hover and sinks on press. `job` adds a coloured top edge for that job; the job's name must still
	// appear in the card. `flush` drops the padding for cards holding lists or tables.
	//
	// The calmer hub (DESIGN.md "Cards and section labels"): a header is a small grey caps label,
	// an optional quiet count and a link, over a hairline. The tinted icon tile is off; `tile`
	// brings it back for the few dashboards that want it. Cards are flat with a hairline.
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
		elevation,
		wash,
		job,
		sem,
		tile = false,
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
		/** Depth: 'flat' | 'raised' (the default; 'flat' for tone tint) | 'lifted' (the one lead card). */
		elevation?: 'flat' | 'raised' | 'lifted';
		/** A job (`sound`...) or hue (`orange`...) whose soft background washes a LIFTED card. A headed lifted
		 *  card with none takes its header's hue. Never green, red or grey: those are status. */
		wash?: string;
		job?: Job;
		/** A key in #lib/semantics.ts: with `tile`, the header gets that icon tile and a tint of its hue. */
		sem?: string;
		/** Draw the header's icon tile (default off: a section is a label, not an icon). */
		tile?: boolean;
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
	const elev = $derived(elevation ?? (tone === 'tint' ? 'flat' : 'raised'));
	const JOBS = ['sound', 'pp', 'stream', 'cam', 'photo', 'video'];
	const washBg = $derived.by(() => {
		if (elev !== 'lifted') return undefined;
		const k = wash ?? (title && signed && tile ? lookup(tileSem).hue : undefined);
		if (!k || ['ok', 'warn', 'neutral', 'slate'].includes(k)) return undefined;
		return JOBS.includes(k) ? `var(--${k}bg)` : `var(--a-${k}bg)`;
	});
	// A headed card has its icon tile only when asked (`tile`): the named one, else one read from the title.
	const signed = $derived(/^\/(my|admin|wiki|welcome|worship-team)(\/|$)/.test(page.url.pathname));
	const tileSem = $derived(sem ?? (title ? semForTitle(title, page.url.pathname) : 'fallback'));

	// The header is ONE line at every width: the icon tile, the title (which truncates to two
	// lines), the figure, then the link. When the link's words would not fit beside the title,
	// the link drops to its arrow alone (it keeps its words as its accessible name and tooltip).
	function fit(header: HTMLElement) {
		const run = () => {
			const link = header.querySelector<HTMLElement>('.ch-link');
			const text = header.querySelector<HTMLElement>('.ch-text');
			if (!link || !text) return;
			const label = link.querySelector<HTMLElement>('.ch-link-label');
			if (!label) return;
			const cs = getComputedStyle(header);
			const avail = header.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
			const gap = parseFloat(cs.columnGap) || 0;
			const tile = header.querySelector<HTMLElement>('.ch-tile');
			const fig = header.querySelector<HTMLElement>('.ch-fig');
			const linkFull = link.offsetWidth - label.offsetWidth + label.scrollWidth;
			// The title on one line (it may be wrapping or clamped now).
			const kept = text.style.cssText;
			text.style.cssText =
				'display:inline-block;white-space:nowrap;position:absolute;visibility:hidden';
			const natural = text.offsetWidth;
			text.style.cssText = kept;
			const parts = [
				tile ? tile.offsetWidth : 0,
				natural + (fig ? fig.offsetWidth + 12 : 0),
				linkFull
			].filter((w) => w > 0);
			const need = parts.reduce((a, b) => a + b, 0) + gap * (parts.length - 1);
			if (need > avail) header.dataset.tight = '';
			else delete header.dataset.tight;
		};
		const ro = new ResizeObserver(run);
		ro.observe(header);
		void document.fonts?.ready.then(run);
		run();
		return { destroy: () => ro.disconnect() };
	}
</script>

{#if href}
	<a
		{href}
		data-tour={tour}
		class="card link pad-{pad} tone-{tone} elev-{elev} {extra}"
		class:job={!!job}
		class:washed={!!washBg}
		style:--washbg={washBg}
		style:--jobc={job ? `var(--${job}solid)` : undefined}
	>
		{@render children()}
	</a>
{:else if title}
	<svelte:element
		this={as}
		data-tour={tour}
		class="card headed tone-{tone} elev-{elev} {extra}"
		data-hue={tile && signed && tone === 'default' && !washBg ? lookup(tileSem).hue : undefined}
		class:line={pad === 'line'}
		class:job={!!job}
		class:washed={!!washBg}
		class:hue-wash={!!washBg && !wash}
		style:--washbg={washBg}
		style:--jobc={job ? `var(--${job}solid)` : undefined}
		aria-labelledby={hid}
	>
		<header
			class="ch"
			class:tinted={tile && signed}
			data-hue={tile && signed ? lookup(tileSem).hue : undefined}
			use:fit
		>
			{#if tile && signed}<span class="ch-tile"><IconTile sem={tileSem} size="sm" /></span>{/if}
			<svelte:element this={`h${level}`} class="ch-title" id={hid}>
				<span class="ch-text">{title}</span>
				{#if figure !== undefined && figure !== ''}
					<span class="ch-fig fig-{figureTone}" use:changed>{figure}</span>
				{/if}
			</svelte:element>
			{#if link}
				<a class="ch-link" href={link.href} title={link.label}>
					<span class="ch-link-label">{link.label}</span><span class="ch-chev">
						<Icon name="chevron" size={18} />
					</span>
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
		class="card pad-{pad} tone-{tone} elev-{elev} {extra}"
		class:job={!!job}
		class:washed={!!washBg}
		style:--washbg={washBg}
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
		background: var(--card-sheen);
		border-radius: var(--r-lg);
		box-shadow: var(--card-elev);
		color: var(--ink);
		overflow: hidden;
	}
	/* Depth: --card-elev is what it rests at, --card-up what hover rises to (one level). */
	.elev-flat {
		--card-elev: var(--elev-flat);
		--card-up: var(--elev-raised);
	}
	.elev-raised {
		--card-elev: var(--elev-raised);
		--card-up: var(--elev-lifted);
	}
	.elev-lifted {
		--card-elev: var(--elev-lifted);
		--card-up: var(--elev-lifted);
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
		padding: var(--s-1) var(--card-pad);
		border-bottom: 1px solid var(--ln);
	}
	/* The band (2026-12-03): the card's hue fades in from behind its icon tile and gives way to the
	   neutral --sf2 by the middle, with a thin line of the hue along the top edge. Enough that a page
	   of cards has colour, never a solid coloured band per card (the 2026-11-30 "shouting" problem).
	   The one lifted lead card tints its whole band, over its wash. */
	.ch.tinted {
		justify-content: flex-start;
		gap: var(--s-2) var(--s-3);
		background:
			linear-gradient(
				90deg,
				color-mix(in srgb, var(--hue) var(--band-k), var(--card-head)) 0,
				color-mix(in srgb, var(--hue) calc(var(--band-k) * 0.35), var(--card-head)) 45%,
				var(--card-head) 80%
			),
			var(--card-head);
		box-shadow: inset 0 var(--card-stripe) 0 color-mix(in srgb, var(--hue) 75%, transparent); /* raw-ok: stripe in a mixed colour */
		border-bottom-color: color-mix(in srgb, var(--hue) calc(var(--band-k) * 1.5), var(--ln));
	}
	/* The hue carries on into the body as a faint light from the top left corner. */
	.headed[data-hue] {
		background:
			radial-gradient(
				140% 90% at 0 0,
				color-mix(in srgb, var(--hue) var(--glow-k), transparent),
				transparent 70%
			),
			var(--card-sheen);
	}
	/* The lifted lead card's band: its hue background at --lift-band-k (0% in the hub look, where a
	   header is neutral and colour lives in chips). */
	.elev-lifted .ch.tinted {
		background: color-mix(in srgb, var(--huebg) var(--lift-band-k), var(--card-head));
		border-bottom-color: color-mix(in srgb, var(--hue) calc(var(--lift-band-k) * 0.4), var(--ln));
	}
	.ch-tile {
		display: inline-flex;
		flex: none;
	}
	.ch-title {
		display: flex;
		align-items: baseline;
		/* A phone: the figure drops under the title rather than squeezing it into a broken word. */
		flex-wrap: wrap;
		gap: 0 var(--s-3);
		flex: 1 1 auto;
		min-width: 0;
		/* A small grey caps label (the take's quiet pass); the page's own title is the one big thing. */
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		line-height: var(--lh-snug);
		color: var(--ink3);
	}
	.ch-text {
		min-width: 0;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: break-word;
	}
	/* Wider than a phone, the title is one line (an ellipsis if it must), so side-by-side cards keep
	   equal header heights. */
	@media (min-width: 720px) {
		.ch-title {
			flex-wrap: nowrap;
		}
		.ch-text {
			display: block;
			white-space: nowrap;
			text-overflow: ellipsis;
		}
	}
	.ch-fig {
		flex: none;
		/* A quiet count: plain grey words, never a pill, and not in caps. */
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		letter-spacing: 0;
		text-transform: none;
		color: var(--ink3);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	.fig-ok {
		color: var(--ok);
		font-weight: var(--w-bold);
	}
	.fig-warn {
		color: var(--warn);
		font-weight: var(--w-bold);
	}
	.fig-bad {
		color: var(--bad);
		font-weight: var(--w-bold);
	}
	.fig-sky {
		color: var(--acc);
		font-weight: var(--w-bold);
	}
	/* In the hub look a toned figure is a small chip on its own tint: colour carries meaning only
	   as a chip beside the words, never as a band (2026-12-03). */
	:global(:root[data-look='app']) .ch-fig:is(.fig-ok, .fig-warn, .fig-bad, .fig-sky) {
		display: inline-flex;
		align-items: center;
		min-height: 24px;
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	:global(:root[data-look='app']) .fig-ok {
		background: var(--okbg);
	}
	:global(:root[data-look='app']) .fig-warn {
		background: var(--warnbg);
	}
	:global(:root[data-look='app']) .fig-bad {
		background: var(--badbg);
	}
	:global(:root[data-look='app']) .fig-sky {
		background: var(--accbg);
	}
	.ch-link {
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		gap: var(--s-h);
		min-height: var(--tap);
		margin-right: calc(-1 * var(--s-2));
		padding: 0 var(--s-2) 0 var(--s-3);
		border-radius: var(--r-sm);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		white-space: nowrap;
		text-decoration: none;
		transition: background-color var(--dur-2) var(--press);
	}
	.ch-link-label {
		display: inline-block;
		max-width: 24ch;
		overflow: hidden;
		white-space: nowrap;
	}
	.ch:global([data-tight]) .ch-link-label {
		max-width: 0;
	}
	.ch:global([data-tight]) .ch-link {
		padding-left: var(--s-2);
		min-width: var(--tap);
		justify-content: center;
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
	}
	/* In the hub look a tinted card is one surface: its header takes the card's own fill, never a
	   white band over a tinted body (2026-12-03 layout pass). */
	:global(:root[data-look='app']) .tone-tint,
	:global(:root[data-look='app']) .tone-sky {
		--card-head: transparent;
	}
	/* No tinted cards in the hub look (the take, "What the plan missed" 1): a quiet or lead card is
	   the plain surface with its hairline; colour stays on `tone="warn"` ("needed", amber). */
	:global(:root[data-look='app']) .tone-tint,
	:global(:root[data-look='app']) .tone-sky {
		background: var(--sf);
		box-shadow: var(--card-elev);
	}
	.tone-sky {
		background: var(--lead);
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			var(--card-elev),
			inset 0 0 0 1px color-mix(in srgb, var(--sky) 30%, transparent);
	}
	.tone-sky .ch {
		border-color: color-mix(in srgb, var(--sky) 25%, transparent);
	}
	/* Lead-card tint: a wash of the job or hue over the card (or the lead sky), strong enough to see,
	   light enough that ink and --ink3 keep AA (measured in DESIGN.md "Depth and surfaces"). */
	/* The wash is full strength at the top left and eases to half by the far corner, so the lead card
	   has light and direction rather than a flat fill (never stronger than the measured full wash). */
	/* A wash read from the header's hue (no `wash` asked for) follows --hue-wash-k. */
	.elev-lifted.washed.hue-wash {
		--wash-k: var(--hue-wash-k);
	}
	.elev-lifted.washed {
		background:
			linear-gradient(
				135deg,
				color-mix(in srgb, var(--washbg) var(--wash-k), transparent) 0,
				color-mix(in srgb, var(--washbg) calc(var(--wash-k) * 0.5), transparent) 100%
			),
			var(--sf);
	}
	.elev-lifted.washed.tone-sky {
		background:
			linear-gradient(
				color-mix(in srgb, var(--washbg) var(--wash-k), transparent),
				color-mix(in srgb, var(--washbg) var(--wash-k), transparent)
			),
			var(--lead);
	}
	.tone-warn {
		background: var(--warnbg);
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			var(--card-elev),
			inset 0 0 0 1px color-mix(in srgb, var(--warn) 30%, transparent);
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
			box-shadow: var(--card-up);
			transform: translateY(var(--lift));
			background: var(--sf2);
		}
	}
	/* Press sinks: back down to the rest level, no shadow growth, and a hair smaller. */
	.link:active {
		box-shadow: var(--card-elev);
		transform: translateY(0) scale(0.985);
	}
</style>
