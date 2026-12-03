<script lang="ts">
	// A question with a row of big choices under it (ChoiceChip radios or checkboxes), the one
	// group shape the in-app forms share: bold legend, optional hint, wrapping chips.
	import type { Snippet } from 'svelte';

	let { legend, hint, children }: { legend: string; hint?: string; children: Snippet } = $props();
</script>

<fieldset>
	<legend>{legend}</legend>
	{#if hint}<p>{hint}</p>{/if}
	<div class="chips">{@render children()}</div>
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
</style>
