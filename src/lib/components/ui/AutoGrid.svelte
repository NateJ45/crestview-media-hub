<script lang="ts">
	// Equal columns that fill the width: as many as fit at `min`, never fewer than one. For tiles
	// and short fields so a page needs no grid CSS of its own.
	import type { Snippet } from 'svelte';

	let {
		min = '14rem',
		gap = 'var(--s-3)',
		as = 'div',
		align = 'stretch',
		pack = false,
		label,
		tour,
		children
	}: {
		/** A `data-tour` key (#lib/tours). */
		tour?: string;
		/** The narrowest a column may be (a CSS length). */
		min?: string;
		gap?: string;
		as?: 'div' | 'ul';
		align?: 'stretch' | 'end' | 'start';
		/** Cards of very different heights: pack them down the columns, so a short card leaves
		 *  no hole under it. Reading and tab order then run down each column in turn. */
		pack?: boolean;
		label?: string;
		children: Snippet;
	} = $props();
</script>

<svelte:element
	this={as}
	class="ag"
	class:list={as === 'ul'}
	class:pack
	aria-label={label}
	data-tour={tour}
	style:--min={min}
	style:--gap={gap}
	style:align-items={align === 'stretch' ? undefined : align === 'end' ? 'end' : 'start'}
>
	{@render children()}
</svelte:element>

<style>
	.ag {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--min)), 1fr));
		gap: var(--gap);
		min-width: 0;
	}
	.ag.pack {
		display: block;
		columns: var(--min);
		column-gap: var(--gap);
	}
	.ag.pack > :global(*) {
		break-inside: avoid;
		margin-block-end: var(--gap);
	}
	.ag.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.ag.list > :global(li) {
		display: flex;
		min-width: 0;
	}
</style>
