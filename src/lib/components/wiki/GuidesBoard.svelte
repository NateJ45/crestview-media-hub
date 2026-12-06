<script lang="ts">
	// The guides home's body (2026-12-05 polish). DOM order is reading order on a phone: the
	// search field, "Something's wrong?" and your unfinished guides, the sections, then what
	// changed lately. From 1280px the sections take the main column and the rest sit in a side
	// column beside them (grid areas, so nothing is drawn twice).
	import SearchPill from './SearchPill.svelte';
	import SectionCards from './SectionCards.svelte';
	import TroubleRows from './TroubleRows.svelte';
	import GuideShelf from './GuideShelf.svelte';
	import type { WikiPageSummary, WikiTreeNode } from '#lib/wiki/types.js';

	let {
		tree,
		count,
		fixes,
		door,
		academy,
		read,
		going,
		recent,
		docs = false
	}: {
		tree: WikiTreeNode[];
		count: number;
		fixes: WikiPageSummary[];
		door: boolean;
		academy: boolean;
		read: string[];
		going: { page: WikiPageSummary; percent: number }[];
		recent: WikiPageSummary[];
		docs?: boolean;
	} = $props();
</script>

<div class="board">
	<div class="find"><SearchPill {count} /></div>
	{#if fixes.length || going.length}
		<div class="side stack">
			{#if fixes.length}<TroubleRows {fixes} {door} />{/if}
			<GuideShelf {going} recent={[]} />
		</div>
	{/if}
	<div class="main"><SectionCards {tree} {academy} {read} {docs} /></div>
	{#if recent.length}
		<div class="late stack"><GuideShelf going={[]} {recent} /></div>
	{/if}
</div>

<style>
	.board {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		min-width: 0;
	}
	.board > * {
		min-width: 0;
	}
	.side,
	.late {
		gap: var(--gutter);
	}
	@media (min-width: 1280px) {
		.board {
			grid-template-columns: minmax(0, 2fr) minmax(18rem, 1fr);
			grid-template-areas:
				'find find'
				'main side'
				'main late'
				'main .';
			grid-template-rows: auto auto auto 1fr;
			align-items: start;
		}
		.find {
			grid-area: find;
		}
		.main {
			grid-area: main;
		}
		.side {
			grid-area: side;
		}
		.late {
			grid-area: late;
		}
	}
</style>
