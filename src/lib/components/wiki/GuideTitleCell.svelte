<script lang="ts">
	// A guide's title cell in the leaders' guide list: the title, its one-line summary, and a
	// quiet note where there is one. In the tree a guide under another steps in one notch a
	// level, with a short elbow that ties it to its parent; `depth` 0 is a flat row (a search or
	// a narrowed view, where the tree would mislead). On a phone the step is small and the elbow
	// goes, because the row is a list item there.
	import { StatusChip } from '#lib/components/ui/index.js';

	let {
		title,
		summary = '',
		depth = 0,
		note = ''
	}: {
		title: string;
		summary?: string;
		/** How many guides sit above it in the tree; 0 for a flat row. */
		depth?: number;
		/** A quiet note beside the title ("Unsaved words on this device"). */
		note?: string;
	} = $props();
</script>

<span class="g-row" class:nested={depth > 0} style:--depth={depth}>
	<span class="g-words">
		<span class="cell-main">{title}</span>
		{#if summary}<span class="cell-sub g-sum">{summary}</span>{/if}
	</span>
	{#if note}<StatusChip label={note} tone="neutral" variant="text" />{/if}
</span>

<style>
	.g-row {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-width: 0;
		padding-inline-start: calc(var(--depth, 0) * var(--s-5));
	}
	.g-row.nested::before {
		content: '';
		position: absolute;
		inset-inline-start: calc((var(--depth) - 1) * var(--s-5) + var(--s-1));
		inset-block-start: 0;
		inline-size: var(--s-3);
		block-size: 50%;
		border-inline-start: var(--ring-w-1) solid var(--ln2);
		border-block-end: var(--ring-w-1) solid var(--ln2);
		border-end-start-radius: var(--r-xs);
	}
	.g-words {
		display: grid;
		min-width: 0;
	}
	.g-sum {
		display: -webkit-box;
		-webkit-line-clamp: 1;
		line-clamp: 1;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	@media (max-width: 719.98px) {
		.g-row {
			padding-inline-start: calc(var(--depth, 0) * var(--s-3));
		}
		.g-row.nested::before {
			display: none;
		}
	}
</style>
