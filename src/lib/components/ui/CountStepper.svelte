<script lang="ts">
	// A small whole number as minus, number, plus (DESIGN.md "Components"): how many people a
	// job needs. Both buttons are IconButtons (44px on touch), and at an end they stay focusable
	// and do nothing. `name` posts the number with the form around it.
	import IconButton from './IconButton.svelte';

	let {
		value = $bindable(),
		label,
		name,
		min = 0,
		max = 9,
		zero
	}: {
		value: number;
		/** What is counted, for a screen reader: "Camera needed". */
		label: string;
		name?: string;
		min?: number;
		max?: number;
		/** Words shown in place of 0. */
		zero?: string;
	} = $props();

	const shown = $derived(value === 0 && zero ? zero : String(value));
	const step = (by: number) => (value = Math.min(max, Math.max(min, value + by)));
</script>

<div class="stepper" role="group" aria-label={label}>
	<IconButton
		icon="minus"
		label="One fewer: {label}"
		aria-disabled={value <= min}
		onclick={() => step(-1)}
	/>
	<output class="n" aria-live="polite">{shown}</output>
	<IconButton
		icon="plus"
		label="One more: {label}"
		aria-disabled={value >= max}
		onclick={() => step(1)}
	/>
	{#if name}<input type="hidden" {name} {value} />{/if}
</div>

<style>
	.stepper {
		display: inline-flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--s-1);
	}
	.n {
		min-width: var(--icon-btn);
		text-align: center;
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.stepper :global([aria-disabled='true']) {
		opacity: 0.5;
		cursor: not-allowed;
	}
</style>
