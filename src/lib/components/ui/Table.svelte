<script lang="ts">
	// A styled table. Write normal <thead>/<tbody> inside. `stack` turns each row into a
	// small card under 640px: give every <td> a data-label="Column name".
	// Wide tables without `stack` scroll sideways inside their own box, never the page: the first
	// column stays put (sticky) and the right edge fades while there is more to scroll, so a cut
	// column reads as "scroll", not as the end. docs/DESIGN.md "Toolbar row, edge fades, sticky
	// first column".
	import type { Snippet } from 'svelte';
	import { edgeFade } from '#lib/edge-fade.js';

	let {
		caption,
		captionHidden = false,
		stack = false,
		children
	}: { caption: string; captionHidden?: boolean; stack?: boolean; children: Snippet } = $props();

	let moved = $state(false);
</script>

<div class="wrap" class:stack>
	<div
		class="scroll"
		class:moved
		use:edgeFade={{ left: false }}
		onscroll={(e) => (moved = e.currentTarget.scrollLeft > 2)}
	>
		<table>
			<caption class:visually-hidden={captionHidden}>{caption}</caption>
			{@render children()}
		</table>
	</div>
</div>

<style>
	.wrap {
		overflow: hidden;
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
		background: var(--sf);
	}
	.scroll {
		overflow-x: auto;
		overscroll-behavior-x: contain;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--t-base);
	}
	caption {
		text-align: left;
		padding: var(--s-4) var(--s-5) var(--s-2);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.wrap :global(th) {
		text-align: left;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
		background: var(--sf2);
		padding: var(--s-3) var(--s-5);
		border-bottom: 1px solid var(--ln);
		white-space: nowrap;
	}
	.wrap :global(td) {
		padding: var(--s-4) var(--s-5);
		border-bottom: 1px solid var(--ln);
		vertical-align: middle;
	}
	/* A number column: add class="num" to its th and td. */
	.wrap :global(.num) {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.wrap :global(tbody tr:last-child td) {
		border-bottom: 0;
	}
	.wrap :global(tbody td) {
		transition: background-color var(--dur-1) var(--press);
	}
	.wrap :global(tbody tr:hover td) {
		background: color-mix(in srgb, var(--sf2) 50%, transparent);
	}
	/* The first column stays while the rest scrolls (a `stack` table is cards on a phone, so only
	   from 640px); a hairline shows once it has moved. */
	.wrap :global(tr > :first-child) {
		position: sticky;
		left: 0;
		z-index: 1;
		background: var(--sf);
	}
	.wrap :global(thead tr > :first-child) {
		background: var(--sf2);
	}
	.wrap :global(tbody tr:hover td:first-child) {
		background: color-mix(in srgb, var(--sf2) 50%, var(--sf));
	}
	.moved :global(tr > :first-child) {
		box-shadow: 1px 0 0 var(--ln); /* raw-ok: one-pixel edge beside a sticky column */
	}
	@media (max-width: 639.98px) {
		.stack {
			background: transparent;
			box-shadow: none;
		}
		.stack :global(thead) {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.stack :global(tbody) {
			display: flex;
			flex-direction: column;
			gap: var(--s-3);
		}
		.stack :global(tr > :first-child) {
			position: static;
			background: transparent;
			box-shadow: none;
		}
		.stack :global(tr) {
			display: block;
			background: var(--sf);
			border-radius: var(--r-lg);
			box-shadow: var(--e-1);
			padding: var(--s-2) 0;
		}
		/* A row heading is the card's title: no heading rule under it. */
		.stack :global(tbody th) {
			display: block;
			border-bottom: 0;
			padding: var(--s-2) var(--s-4);
			background: transparent;
		}
		.stack :global(td) {
			display: flex;
			justify-content: space-between;
			gap: var(--s-4);
			border-bottom: 0;
			padding: var(--s-2) var(--s-4);
		}
		.stack :global(td[data-label])::before {
			content: attr(data-label);
			font-size: var(--t-sm);
			font-weight: var(--w-semi);
			color: var(--ink2);
		}
		.stack caption {
			padding-inline: 0;
		}
	}
</style>
