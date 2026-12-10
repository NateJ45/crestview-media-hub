<script lang="ts">
	// Aligned two columns (DESIGN.md "Split list", 2026-12-10): what a row is on the left at one
	// width for every row, what it holds next to it, and an optional chip or action right beside
	// that (never flung to the far edge of a wide card). Rows are `SplitRow`s, hairlines between
	// them, 44px tall at least. A narrow list puts the detail under the name.
	import type { Snippet } from 'svelte';

	let {
		label,
		flush = false,
		children
	}: {
		/** An accessible name when the list has no heading of its own. */
		label?: string;
		/** Rows pad themselves to the card's edge (inside a flush card or a settings panel). */
		flush?: boolean;
		children: Snippet;
	} = $props();
</script>

<div class="wrap">
	<ul class="split" class:flush aria-label={label}>
		{@render children()}
	</ul>
</div>

<style>
	.wrap {
		container: split / inline-size;
		min-width: 0;
	}
	.split {
		display: grid;
		grid-template-columns: minmax(0, var(--split-term)) minmax(0, 1fr) auto;
		column-gap: var(--s-4);
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.split.flush {
		padding-inline: var(--card-pad);
	}
</style>
