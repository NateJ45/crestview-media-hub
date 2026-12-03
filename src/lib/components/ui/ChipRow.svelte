<script lang="ts">
	// A row of `Chip`s: one line that scrolls sideways when it does not fit, never a second row.
	// An edge fade appears only on the side that has more (`edgeFade`), and not at all when
	// everything fits. docs/DESIGN.md "Chips and filters".
	// `kind="views"`: the chips are the views of one page (`?view=`), link chips with
	// `replace`, single choice. The row is then a <nav> and brings the selected chip into view.
	// `wrap`: the chips wrap onto a second line instead of scrolling sideways (a short filter
	// with counts that must all be seen at 320px).
	import type { Snippet } from 'svelte';
	import { edgeFade } from '#lib/edge-fade.js';

	let {
		label,
		kind = 'filter',
		wrap = false,
		tour,
		children
	}: {
		label: string;
		/** `filter`: chips that narrow a list. `views`: link chips, the views of this page. */
		kind?: 'filter' | 'views';
		/** Wrap to a second line instead of scrolling sideways. */
		wrap?: boolean;
		/** A `data-tour` key (#lib/tours). */
		tour?: string;
		children: Snippet;
	} = $props();

	let el = $state<HTMLElement>();
	// Views: the selected chip is brought into view inside the row only (never scrolls the page).
	$effect(() => {
		const row = el;
		if (!row || kind !== 'views') return;
		const on = row.querySelector<HTMLElement>('[aria-current]');
		if (!on) return;
		const pad = 32;
		if (on.offsetLeft < row.scrollLeft + pad) row.scrollLeft = Math.max(0, on.offsetLeft - pad);
		else if (on.offsetLeft + on.offsetWidth > row.scrollLeft + row.clientWidth - pad)
			row.scrollLeft = on.offsetLeft + on.offsetWidth - row.clientWidth + pad;
	});
</script>

<svelte:element
	this={kind === 'views' ? 'nav' : 'div'}
	bind:this={el}
	class="chips"
	class:wrap
	role={kind === 'views' ? undefined : 'group'}
	aria-label={label}
	use:edgeFade
	data-tour={tour ? `chip-row ${tour}` : 'chip-row'}
>
	{@render children()}
</svelte:element>

<style>
	.chips {
		display: flex;
		flex-wrap: nowrap;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
		overflow-x: auto;
		/* Room for the focus ring and the selected ring, which would be clipped otherwise. */
		padding: var(--s-1);
		margin: calc(var(--s-1) * -1);
		scrollbar-width: none;
		overscroll-behavior-x: contain;
	}
	.chips::-webkit-scrollbar {
		display: none;
	}
	.chips.wrap {
		flex-wrap: wrap;
		overflow-x: visible;
	}
</style>
