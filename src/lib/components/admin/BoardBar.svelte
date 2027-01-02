<script lang="ts">
	// The strip above a board: how far along it is, in words with a bar beside them ("7 of 12
	// joined or closed"), and an optional control on the right (the All and Mine choice).
	// The words always show, so the bar's colour is never the only signal.
	import type { Snippet } from 'svelte';
	import { ProgressBar } from '../ui/index.js';

	let {
		label,
		value,
		max,
		unit,
		zero,
		children
	}: {
		label: string;
		value: number;
		max: number;
		unit: string;
		/** Words while nobody is there yet, when "None yet, 11 to go" would not say eleven what. */
		zero?: string;
		children?: Snippet;
	} = $props();
</script>

<div class="bb">
	<div class="meter"><ProgressBar {label} {value} {max} {unit} {zero} /></div>
	{#if children}<div class="pick">{@render children()}</div>{/if}
</div>

<style>
	.bb {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3) var(--s-5);
		margin-bottom: var(--s-3);
	}
	.meter {
		flex: 1 1 18rem;
		min-width: 0;
		max-width: 34rem;
	}
	.pick {
		flex: none;
	}
</style>
