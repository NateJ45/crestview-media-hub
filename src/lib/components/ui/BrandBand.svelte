<script lang="ts">
	// The branded band (DESIGN.md "The branded band"): the logo's navy with its cross mark large
	// and faint at the right, always whole: it is as tall as the card allows and never cut off. ONE place only: the next date's card on My Schedule
	// (NextDate). The navy frame carries the brand everywhere else.
	// Inside it the everyday tokens (ink, surfaces, rings, buttons) are the band's own, so any
	// component placed here is readable without a variant; a menu or sheet that opens out of it goes
	// back to the page's. The mark is the logo file's own cross, so the two can never differ.
	import type { Snippet } from 'svelte';
	import logo from '#lib/assets/media-team-logo-mark.svg?raw';

	let { children }: { children: Snippet } = $props();

	// The last five shapes of the logo file are the cross mark (its left 54 by 53).
	const mark = (logo.match(/<path[^>]+>/g) ?? []).slice(-5).join('');
</script>

<div class="keep">
	<div class="bb">
		<svg
			class="mark"
			viewBox="0 0 54 53"
			preserveAspectRatio="xMaxYMid meet"
			aria-hidden="true"
			focusable="false"
		>
			{@html mark}
		</svg>
		{@render children()}
	</div>
</div>

<style>
	/* The page's own values, kept for whatever opens out of the band. */
	.keep {
		--pg-ink: var(--ink);
		--pg-ink2: var(--ink2);
		--pg-ink3: var(--ink3);
		--pg-acc: var(--acc);
		--pg-sf: var(--sf);
		--pg-sf2: var(--sf2);
		--pg-ln: var(--ln);
		--pg-ln2: var(--ln2);
		--pg-btn: var(--btn);
		--pg-btnink: var(--btnink);
		--pg-ring: var(--ring);
		--pg-ring-firm: var(--ring-firm);
		--pg-btn2-ring: var(--btn2-ring);
		--pg-btn2-ring-hover: var(--btn2-ring-hover);
		min-width: 0;
	}
	.bb {
		--ink: var(--brand-band-ink);
		--ink2: var(--brand-band-ink2);
		--ink3: var(--brand-band-ink2);
		--acc: var(--brand-band-ink);
		--sf: var(--brand-band-well);
		--sf2: var(--brand-band-hover);
		--ln: var(--brand-band-line);
		--ln2: var(--brand-band-firm);
		--btn: var(--brand-band-ink);
		--btnink: var(--brand-band);
		--btn2-ink: var(--brand-band-ink);
		--ring: inset 0 0 0 var(--ring-w-1) var(--brand-band-line);
		--ring-firm: inset 0 0 0 var(--ring-w-1) var(--brand-band-firm);
		--btn2-ring: var(--ring-firm);
		--btn2-ring-hover: inset 0 0 0 var(--ring-w-1) var(--brand-band-ink);
		position: relative;
		isolation: isolate;
		/* clip, not hidden: a scroll container here would hold the title's tuck into the rail. */
		overflow: clip;
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--brand-band);
		color: var(--brand-band-ink);
	}
	.mark {
		position: absolute;
		z-index: -1;
		/* The box is the card less its padding and the drawing fits inside it, held to the right, so
		   the whole cross shows at any size: a wide card limits it by height, a narrow one by width. */
		inset: var(--s-4);
		width: calc(100% - 2 * var(--s-4));
		height: calc(100% - 2 * var(--s-4));
		opacity: var(--brand-mark-k);
		pointer-events: none;
	}
	.mark :global(path) {
		fill: var(--brand-mark);
	}
	@media (min-width: 640px) {
		.bb {
			padding: var(--s-5);
		}
	}
	/* A title and what follows it read as one block here. */
	.bb :global(.ph .below) {
		padding-top: 0;
	}
	.bb :global(:focus-visible) {
		outline-color: var(--brand-band-ink);
	}
	.bb :global(.btn.primary:hover) {
		background: color-mix(in srgb, var(--brand-band-ink) 88%, var(--brand-band));
	}
	/* Status words wear the band's ink here: the word and its glyph carry the meaning. */
	.bb :global(.sc) {
		color: var(--brand-band-ink);
	}
	.bb :global(.sc.chip) {
		background: var(--brand-band-well);
	}
	.bb :global(:is(dialog, [popover])) {
		--ink: var(--pg-ink);
		--ink2: var(--pg-ink2);
		--ink3: var(--pg-ink3);
		--acc: var(--pg-acc);
		--sf: var(--pg-sf);
		--sf2: var(--pg-sf2);
		--ln: var(--pg-ln);
		--ln2: var(--pg-ln2);
		--btn: var(--pg-btn);
		--btnink: var(--pg-btnink);
		--ring: var(--pg-ring);
		--ring-firm: var(--pg-ring-firm);
		--btn2-ink: var(--pg-ink);
		--btn2-ring: var(--pg-btn2-ring);
		--btn2-ring-hover: var(--pg-btn2-ring-hover);
		color: var(--pg-ink);
	}
</style>
