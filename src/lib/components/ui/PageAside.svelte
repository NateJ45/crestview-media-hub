<script lang="ts">
	// A page aside: a sticky right column of info and actions for THIS page only, for pages that
	// keep a reading measure (a guide, a lesson, This Sunday, a job path, a person, an editor).
	// It is never navigation (the sidebar and the phone bar are the one navigation) and never
	// holds content that exists nowhere else on the page in a way a phone could not reach.
	//
	// Layout comes from the page's own width (a container query, so a guide beside its tree
	// folds sooner than a page without one): from 62rem the aside is a 20rem column under the
	// top rail (`--rail-top`), scrolling by itself when it is taller than the window; below
	// that it is a normal block after the page (`first` puts it before). Nothing is hidden.
	// With a `measure` the page reads like a document (Notion, Confluence): the text column sits in
	// the middle of the panel and the aside is pinned to the panel's right edge; when the panel is
	// too narrow to centre the text and still fit the aside, the text slides left first. "Centre"
	// means the centre of the window, not of the panel: the panel sits right of the sidebar (and a
	// guide's tree), so the page measures how far its own centre is from the window's (`--screen-shift`, `src/lib/screen-centre.ts`)
	// and the left track takes that off. Until the script has measured, `--screen-early` (app.css) is
	// the frame's own share of it, so the text does not slide sideways when the page wakes.
	// The snippet bits that only make sense in one state can use the global classes
	// `pa-beside-only` and `pa-folded-only`.
	// docs/DESIGN.md "Page aside".
	import type { Snippet } from 'svelte';
	import { screenShift } from '#lib/screen-centre.js';

	let {
		children,
		aside,
		label = 'About this page',
		first = false,
		compact = false,
		measure,
		pair = false
	}: {
		children: Snippet;
		aside: Snippet;
		/** The aside's accessible name (a landmark), e.g. "Your progress in this course". */
		label?: string;
		/** On a narrow screen put the aside before the page instead of after it. */
		first?: boolean;
		/** A narrower aside (17rem) that shows from 54rem of page width, for pages beside a tree. */
		compact?: boolean;
		/** A reading measure for the page beside the aside ("50rem"); omit for the full width. */
		measure?: string;
		/** With a `measure` and `compact`: the words and the aside sit next to each other, centred
		 *  together, instead of the words in the middle and the aside at the panel's far edge. */
		pair?: boolean;
	} = $props();
</script>

<div
	class="pa"
	class:compact
	class:pair
	class:doc={!!measure}
	style:--pa-measure={measure}
	use:screenShift
>
	<div class="grid" class:first>
		<div class="main">{@render children()}</div>
		<aside class="side" aria-label={label}>
			<div class="in">{@render aside()}</div>
		</aside>
	</div>
</div>

<style>
	.pa {
		container: pa / inline-size;
		min-width: 0;
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		align-items: start;
		min-width: 0;
	}
	.main,
	.side {
		min-width: 0;
	}
	.main {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		max-width: var(--pa-measure, none);
	}
	.first .side {
		order: -1;
	}
	.in {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	/* A card never gives up height: in a height-limited column flex children would otherwise shrink
	   and clip their own content, so the column scrolls as a whole instead. */
	.in > :global(*) {
		flex: 0 0 auto;
		min-height: auto;
	}
	@container pa (min-width: 62rem) {
		.grid {
			grid-template-columns: minmax(0, var(--pa-measure, 1fr)) var(--aside-w, 20rem);
		}
		.first .side {
			order: 0;
		}
		/* The column runs the full height of the page (the grid's `align-items: start` would cut it
		   to its own cards), so the sticky block below has room to travel down with the reader. */
		.side {
			display: block !important;
			align-self: stretch;
		}
		/* Sticky under the rail; the padding and negative margin keep focus rings from clipping. */
		.in {
			position: sticky;
			top: calc(var(--rail-top, 0px) + var(--gutter));
			max-height: calc(100dvh - var(--rail-top, 0px) - 2 * var(--gutter));
			overflow-y: auto;
			overscroll-behavior: contain;
			padding: var(--s-1);
			margin: calc(var(--s-1) * -1);
		}
	}
	/* Document pages: text centred on the window, aside on the far right. The left track puts the
	   text's middle at the panel's middle minus --screen-shift (the window's middle); it never goes below
	   0 or leaves the right track narrower than the aside, so on a tighter panel the text moves left
	   rather than squeezing. */
	.doc {
		--pa-left: clamp(
			0px,
			50% - var(--screen-shift, var(--screen-early, 0px)) - var(--pa-measure) / 2 - var(--gutter),
			100% - var(--pa-measure) - var(--aside-w, 20rem) - 2 * var(--gutter)
		);
	}
	.doc.compact {
		--pa-left: clamp(
			0px,
			50% - var(--screen-shift, var(--screen-early, 0px)) - var(--pa-measure) / 2 - var(--gutter),
			100% - var(--pa-measure) - var(--aside-w, 17rem) - 2 * var(--gutter)
		);
	}
	@container pa (min-width: 62rem) {
		.doc:not(.compact) .grid {
			grid-template-columns:
				var(--pa-left) minmax(0, var(--pa-measure))
				minmax(var(--aside-w, 20rem), 1fr);
		}
		.doc:not(.compact) .main {
			grid-column: 2;
			grid-row: 1;
			width: 100%;
		}
		.doc:not(.compact) .side {
			grid-column: 3;
			grid-row: 1;
			justify-self: end;
			width: var(--aside-w, 20rem);
		}
	}
	@container pa (min-width: 54rem) {
		.compact.doc .grid {
			grid-template-columns:
				var(--pa-left) minmax(0, var(--pa-measure))
				minmax(var(--aside-w, 17rem), 1fr);
		}
		.compact.doc .main {
			grid-column: 2;
			grid-row: 1;
			width: 100%;
		}
		.compact.doc .side {
			grid-column: 3;
			grid-row: 1;
			justify-self: end;
			width: var(--aside-w, 17rem);
		}
	}
	@container pa (min-width: 54rem) {
		.compact.doc.pair .grid {
			grid-template-columns: minmax(0, var(--pa-measure)) var(--aside-w, 17rem);
			justify-content: center;
			column-gap: var(--s-8);
		}
		.compact.doc.pair .main {
			grid-column: 1;
		}
		.compact.doc.pair .side {
			grid-column: 2;
		}
	}
	/* Folded: an aside whose every block is beside-only has nothing to say, so no empty landmark. */
	.side:not(:has(.in > :not(:global(.pa-beside-only)))) {
		display: none;
	}
	@container pa (min-width: 54rem) {
		.compact .grid {
			grid-template-columns: minmax(0, var(--pa-measure, 1fr)) var(--aside-w, 17rem);
		}
		.compact .first .side {
			order: 0;
		}
		.compact .in {
			position: sticky;
			top: calc(var(--rail-top, 0px) + var(--gutter));
			max-height: calc(100dvh - var(--rail-top, 0px) - 2 * var(--gutter));
			overflow-y: auto;
			overscroll-behavior: contain;
			padding: var(--s-1);
			margin: calc(var(--s-1) * -1);
		}
		.compact .side {
			display: block !important;
			align-self: stretch;
		}
	}
	:global(.pa-beside-only) {
		display: none !important;
	}
	@container pa (min-width: 62rem) {
		:global(.pa:not(.compact) .pa-beside-only) {
			display: revert !important;
		}
		:global(.pa:not(.compact) .pa-folded-only) {
			display: none !important;
		}
	}
	@container pa (min-width: 54rem) {
		:global(.pa.compact .pa-beside-only) {
			display: revert !important;
		}
		:global(.pa.compact .pa-folded-only) {
			display: none !important;
		}
	}
</style>
