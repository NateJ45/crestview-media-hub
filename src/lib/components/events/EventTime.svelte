<script lang="ts">
	// The start time as a row's leading block (DESIGN.md "Events rota"): the day is already the
	// heading over the row, so the block says when in the day instead of the date a second time.
	// Decoration only: the row's muted line carries the full time in words.
	import { clockWords } from '#lib/meetings.js';

	let { start }: { start: string } = $props();

	// "6:30 pm" as the clock over its half of the day.
	const parts = $derived(clockWords(start).split(' '));
</script>

<span class="tile" aria-hidden="true">
	<span class="c">{parts[0]}</span>
	{#if parts[1]}<span class="h">{parts[1]}</span>{/if}
</span>

<style>
	.tile {
		flex-shrink: 0;
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--s-h);
		width: var(--s-16);
		height: var(--s-12);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
		box-shadow: var(--ring);
		line-height: var(--lh-none);
		font-variant-numeric: tabular-nums;
	}
	.c {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.h {
		font-size: var(--t-xs);
		color: var(--ink2);
		text-transform: uppercase;
	}
</style>
