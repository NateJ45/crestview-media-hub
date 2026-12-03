<script lang="ts">
	// A row of `Chip`s: one line that scrolls sideways when it does not fit, never a second row.
	// An edge fade appears only on the side that has more (`edgeFade`), and not at all when
	// everything fits. docs/DESIGN.md "Chips and filters".
	import type { Snippet } from 'svelte';
	import { edgeFade } from '#lib/edge-fade.js';

	let {
		label,
		tour,
		children
	}: {
		label: string;
		/** A `data-tour` key (#lib/tours). */
		tour?: string;
		children: Snippet;
	} = $props();
</script>

<div
	class="chips"
	role="group"
	aria-label={label}
	use:edgeFade
	data-tour={tour ? `chip-row ${tour}` : 'chip-row'}
>
	{@render children()}
</div>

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
</style>
