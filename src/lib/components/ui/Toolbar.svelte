<script lang="ts">
	// The strip above a table or list: the primary action on the left, a search Field in the
	// middle, filters and a Segmented control on the right. Wraps in that order, so at 320px
	// the action sits first, then the search full width, then the filters.
	import type { Snippet } from 'svelte';

	let {
		start,
		search,
		end,
		label
	}: {
		start?: Snippet;
		search?: Snippet;
		end?: Snippet;
		/** Spoken name of the group of controls, e.g. "Filter people". */
		label?: string;
	} = $props();
</script>

<div class="tb" role="group" aria-label={label}>
	{#if start}<div class="start">{@render start()}</div>{/if}
	{#if search}<div class="mid">{@render search()}</div>{/if}
	{#if end}<div class="end">{@render end()}</div>{/if}
</div>

<style>
	.tb {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3) var(--s-4);
		min-width: 0;
	}
	.start,
	.end {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.mid {
		flex: 1 1 16rem;
		min-width: 0;
	}
	.end {
		margin-left: auto;
	}
	@media (max-width: 639px) {
		.start,
		.end {
			flex: 1 1 100%;
			margin-left: 0;
		}
		.start > :global(*) {
			flex: 1 1 auto;
		}
	}
</style>
