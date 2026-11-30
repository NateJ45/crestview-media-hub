<script lang="ts">
	// A row of `Chip`s: one line that scrolls sideways when it does not fit (a soft fade shows
	// there is more), never a second row. docs/DESIGN.md "Chips and filters".
	import type { Snippet } from 'svelte';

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
		padding: 4px;
		margin: -4px;
		scrollbar-width: none;
		overscroll-behavior-x: contain;
		mask-image: linear-gradient(
			to right,
			transparent 0,
			#000 6px,
			#000 calc(100% - 24px),
			transparent 100%
		);
	}
	.chips::-webkit-scrollbar {
		display: none;
	}
</style>
