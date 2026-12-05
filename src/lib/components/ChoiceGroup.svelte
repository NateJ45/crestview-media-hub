<script lang="ts">
	// A question with a row of big choices under it (ChoiceChip radios or checkboxes), the one
	// group shape the in-app forms share: bold legend, optional hint, wrapping chips. With `grid`
	// the choices sit in equal columns at least `min` wide (give each chip `shape="tile"`); `cols`
	// fixes the count from 480px (one column below it), so a set never ends on an odd one out
	// (in two columns an odd last choice takes the whole row).
	import type { Snippet } from 'svelte';

	let {
		legend,
		hint,
		grid = false,
		min = '13rem',
		cols,
		children
	}: {
		legend: string;
		hint?: string;
		grid?: boolean;
		/** The narrowest a grid column gets before the row drops one. */
		min?: string;
		/** A fixed number of columns from 480px: pick one that divides the number of choices. */
		cols?: number;
		children: Snippet;
	} = $props();
</script>

<fieldset>
	<legend>{legend}</legend>
	{#if hint}<p>{hint}</p>{/if}
	<div
		class="chips"
		class:grid={grid || !!cols}
		class:fixed={!!cols}
		class:two={cols === 2}
		style:--min={grid ? min : undefined}
		style:--cols={cols}
	>
		{@render children()}
	</div>
</fieldset>

<style>
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	legend {
		padding: 0;
		margin-bottom: var(--s-3);
		font-weight: var(--w-semi);
	}
	p {
		margin: calc(var(--s-2) * -1) 0 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(var(--min), 100%), 1fr));
	}
	.fixed {
		grid-template-columns: minmax(0, 1fr);
	}
	@media (min-width: 480px) {
		.fixed {
			grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
		}
		/* In two columns an odd one out takes the whole last row, so the set ends square. */
		.two > :global(:last-child:nth-child(odd)) {
			grid-column: 1 / -1;
		}
	}
</style>
