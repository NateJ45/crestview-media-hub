<script lang="ts">
	// A value this person may not see: the grey words "Not shared with you" at the height of a
	// value, never a blank and never a lock icon. `dd` (the default) is the detail-list form
	// (a <dd> beside its <dt>); DataTable uses the inline form (`dd={false}`) in a cell.
	// docs/DESIGN.md "Bulk selection".
	let { dd = true }: { dd?: boolean } = $props();
</script>

<svelte:element this={dd ? 'dd' : 'span'} class="withheld">Not shared with you</svelte:element>

<style>
	.withheld {
		margin: 0;
		color: var(--ink3);
		font: inherit;
		font-style: normal;
		font-weight: var(--w-regular);
	}
</style>
