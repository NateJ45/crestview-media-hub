<script lang="ts">
	// A small composed block of fixed, glanceable tiles of mixed sizes that tile into a clean
	// rectangle with no holes (docs/DESIGN.md "Bento"). `layout` names the tiles and their sizes;
	// each `BentoTile` takes its `area` letter. It answers to its OWN width (a container query), so
	// the same block works full width on a page and inside a narrow card: wide, then two columns
	// with the lead first, then one stack. Use it for numbers and states that fit at a glance;
	// lists that grow stay in normal cards below it. At most one lifted tile per screen.
	//
	// Layouts (a is the lead, the largest):
	//   academy-4  a lead 2x2, b wide, c and d small     academy-3  a lead 2x2, b and c wide
	//   year-4     a widest, b and c numbers, d the level  year-3  a widest, b and c numbers
	//   solo       a alone
	import type { Snippet } from 'svelte';

	let {
		layout,
		label,
		class: extra = '',
		children
	}: {
		layout: 'academy-4' | 'academy-3' | 'year-4' | 'year-3' | 'solo';
		/** Accessible name for the group of tiles. */
		label?: string;
		class?: string;
		children: Snippet;
	} = $props();
</script>

<div class="box {extra}">
	<div class="bento l-{layout}" role="group" aria-label={label}>
		{@render children()}
	</div>
</div>

<style>
	.box {
		container-type: inline-size;
		min-width: 0;
	}
	.bento {
		--row: 8.25rem;
		display: grid;
		gap: var(--s-3);
		grid-template-columns: minmax(0, 1fr);
		grid-auto-rows: minmax(var(--row), auto);
		min-width: 0;
	}
	.l-year-3,
	.l-year-4 {
		--row: 4.5rem;
	}
	/* Under 15rem: one column, a stack, lead first. */
	.l-academy-4,
	.l-year-4 {
		grid-template-areas: 'a' 'b' 'c' 'd';
	}
	.l-academy-3,
	.l-year-3 {
		grid-template-areas: 'a' 'b' 'c';
	}
	.l-solo {
		grid-template-areas: 'a';
	}
	/* Two columns, the lead across the top. */
	@container (min-width: 15rem) {
		.bento {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.l-academy-4 {
			grid-template-areas: 'a a' 'b b' 'c d';
		}
		.l-academy-3 {
			grid-template-areas: 'a a' 'b b' 'c c';
		}
		.l-year-4 {
			grid-template-areas: 'a a' 'b c' 'd d';
		}
		.l-year-3 {
			grid-template-areas: 'a a' 'b c';
		}
		.l-solo {
			grid-template-areas: 'a a';
		}
	}
	/* Year, a card's width: the three numbers in a row (the lead widest), the level under them. */
	@container (min-width: 19rem) {
		.l-year-4,
		.l-year-3 {
			grid-template-columns: minmax(0, 1.4fr) repeat(2, minmax(0, 1fr));
		}
		.l-year-4 {
			grid-template-areas: 'a b c' 'd d d';
		}
		.l-year-3 {
			grid-template-areas: 'a b c';
		}
	}
	/* Wide: Academy's lead block beside its neighbours, one clean rectangle; Year in one row. */
	@container (min-width: 40rem) {
		.l-academy-4,
		.l-academy-3 {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
		.l-academy-4 {
			grid-template-areas: 'a a b b' 'a a c d';
		}
		.l-academy-3 {
			grid-template-areas: 'a a b b' 'a a c c';
		}
		.l-solo {
			grid-template-areas: 'a a a a';
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@container (min-width: 44rem) {
		.l-year-4 {
			grid-template-columns: minmax(0, 1.8fr) repeat(2, minmax(0, 1fr)) minmax(0, 1.4fr);
			grid-template-areas: 'a b c d';
		}
		.l-year-3 {
			grid-template-columns: minmax(0, 1.8fr) repeat(2, minmax(0, 1fr));
		}
	}
</style>
