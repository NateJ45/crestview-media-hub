<script lang="ts">
	// A titled group of fields inside one form, named by where the words appear ("On the card",
	// "On the job page"). A real fieldset and legend, so a screen reader hears the group name
	// before each field. Groups after the first get a rule and room above. DESIGN.md "Editor
	// action bar" (grouping).
	import type { Snippet } from 'svelte';

	let { label, hint, children }: { label: string; hint?: string; children: Snippet } = $props();
</script>

<fieldset class="grp">
	<legend>{label}</legend>
	{#if hint}<p class="hint">{hint}</p>{/if}
	{@render children()}
</fieldset>

<style>
	.grp {
		display: grid;
		gap: var(--s-5);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.grp:not(:first-of-type) {
		margin-top: var(--s-6);
		padding-top: var(--s-5);
		border-top: 1px solid var(--ln);
	}
	/* Floated, a legend stops riding the fieldset's border and lays out like any other child:
	   the rule above a group runs clear across, and the room under the title is the same in
	   the first group and the rest. Still the fieldset's accessible name. */
	legend {
		float: left;
		width: 100%;
		padding: 0;
		margin-bottom: calc(var(--s-2) * -1);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-head);
		color: var(--ink);
	}
	.hint {
		margin: calc(var(--s-4) * -1) 0 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
