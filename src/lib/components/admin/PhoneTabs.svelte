<script lang="ts">
	// Tabs that exist only below 1024px, for a long page that is two columns on a desktop
	// (the person page): the choice is a Segmented, each panel a `TabPanel`. From 1024px the
	// choice is hidden and every panel shows, as it always did, so desktop loses nothing.
	import { Segmented } from '#lib/components/ui/index.js';

	let {
		tabs,
		value = $bindable(''),
		name,
		legend,
		tour
	}: {
		/** A `data-tour` key (phones only: the tabs are hidden from 1024px). */
		tour?: string;
		tabs: { value: string; label: string }[];
		value?: string;
		name: string;
		legend: string;
	} = $props();
</script>

<div class="pt" data-tour={tour}>
	<Segmented {name} {legend} options={tabs} bind:value />
</div>

<style>
	/* One row of equal tabs across the phone (four short words). */
	.pt :global(.seg) {
		display: flex;
		flex-wrap: nowrap;
		width: 100%;
	}
	.pt :global(.opt) {
		flex: 1 1 auto;
	}
	.pt :global(.opt span) {
		width: 100%;
		padding-inline: var(--s-1h);
	}
	@media (min-width: 1024px) {
		.pt {
			display: none;
		}
	}
</style>
