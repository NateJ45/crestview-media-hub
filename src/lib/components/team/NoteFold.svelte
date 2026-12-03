<script lang="ts">
	// An optional field folded away until someone wants it: "Add a note (optional)". A plain
	// <details>, so it opens without scripts; it starts open when there are already words in it
	// (a refused send hands the typed note back).
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';

	let {
		label = 'Add a note (optional)',
		open = false,
		children
	}: { label?: string; open?: boolean; children: Snippet } = $props();
</script>

<details class="fold" {open}>
	<summary>
		<span class="cv" aria-hidden="true"><Icon name="chevron" size={18} /></span>
		{label}
	</summary>
	<div class="in">{@render children()}</div>
</details>

<style>
	summary {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		color: var(--acc);
		font-weight: var(--w-semi);
		cursor: pointer;
		list-style: none;
		border-radius: var(--r-sm);
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.cv {
		display: grid;
	}
	.cv :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}
	.fold[open] .cv :global(svg) {
		transform: rotate(90deg);
	}
	.in {
		padding-top: var(--s-2);
	}
	@media (prefers-reduced-motion: reduce) {
		.cv :global(svg) {
			transition: none;
		}
	}
</style>
