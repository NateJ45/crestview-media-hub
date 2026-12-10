<script lang="ts">
	// One row of a `SplitList` (DESIGN.md "Split list"): `term` (and a quiet `sub` under it) in the
	// first column, the detail (children) in the second, `end` (one chip or one quiet action) beside
	// the detail. `menu` gives the row the hub's own context menu with the same actions the row
	// offers another way (DESIGN.md "Context menus").
	import type { Snippet } from 'svelte';
	import { optionalMenu, type CtxSpec } from './context-menu.svelte.js';

	let {
		term,
		sub,
		id,
		menu,
		end,
		children
	}: {
		term: string;
		/** One quiet line under the term. */
		sub?: string;
		id?: string;
		menu?: () => CtxSpec | null;
		end?: Snippet;
		children?: Snippet;
	} = $props();
</script>

<li class="row" {id} use:optionalMenu={menu}>
	<span class="term">
		<span class="name">{term}</span>
		{#if sub}<span class="sub">{sub}</span>{/if}
	</span>
	<span class="detail">{@render children?.()}</span>
	{#if end}<span class="end">{@render end()}</span>{/if}
</li>

<style>
	.row {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
		align-items: center;
		min-height: var(--row-table);
		padding-block: var(--s-2);
	}
	.row:not(:first-child) {
		border-top: 1px solid var(--ln);
	}
	.term {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.name {
		font-weight: var(--w-semi);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.sub {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.detail {
		min-width: 0;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.end {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	/* Narrow: the name and the chip or action on the first line, the detail under them. */
	@container split (max-width: 26rem) {
		.row {
			grid-template-columns: minmax(0, 1fr) auto;
			row-gap: var(--s-1);
		}
		.detail {
			grid-column: 1 / -1;
			grid-row: 2;
		}
		.end {
			grid-column: 2;
			grid-row: 1;
		}
	}
</style>
