<script lang="ts">
	// The frame every editor preview sits in: a labelled, focusable card whose content is
	// inert (no tab stops, no clicks) so a preview of a button or link never does anything.
	// When the draft differs from what readers see, a Segmented switch picks "Your draft" or
	// the other copy ("Live" or "Built-in"). The bar's Preview button focuses this card.
	import type { Snippet } from 'svelte';
	import { Segmented } from '#lib/components/ui/index.js';
	import { PREVIEW_ID } from './preview-focus.js';

	let {
		compare,
		view = $bindable('draft'),
		id = PREVIEW_ID,
		children
	}: {
		/** The other copy to compare with ("Live" or "Built-in"); leave out when they match. */
		compare?: string;
		view?: 'draft' | 'other';
		id?: string;
		children: Snippet;
	} = $props();

	const options = $derived(
		compare
			? [
					{ value: 'draft', label: 'Your draft' },
					{ value: 'other', label: compare }
				]
			: []
	);
	$effect(() => {
		if (!compare && view !== 'draft') view = 'draft';
	});
</script>

<div class="pv" {id} tabindex="-1" role="group" aria-label="Preview: how it will look">
	<p class="pv-label">Preview: how it will look</p>
	{#if options.length}
		<Segmented
			{options}
			value={view}
			onchange={(v) => (view = v === 'draft' ? 'draft' : 'other')}
			name="{id}-view"
			legend="Which copy to preview"
		/>
	{/if}
	<div class="pv-body" inert>
		{@render children()}
	</div>
</div>

<style>
	.pv {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
		/* Folded under the form on a tablet, a preview keeps a reader's width, not the page's. */
		max-inline-size: 36rem;
		scroll-margin-top: calc(var(--sticky-top) + var(--s-4));
	}
	.pv:focus-visible {
		outline: 2px solid var(--focus, var(--acc));
		outline-offset: 4px;
		border-radius: var(--r-md);
	}
	.pv-label {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.pv-body {
		pointer-events: none;
		user-select: none;
		min-width: 0;
		overflow: hidden;
	}
	/* A preview is drawn at once: the public scroll reveal never runs inside it. */
	.pv-body :global([data-reveal]) {
		opacity: 1 !important;
		transform: none !important;
	}
	/* The reader-only "Edit this" links are not part of what readers see. */
	.pv-body :global(.edit-this) {
		display: none;
	}
</style>
