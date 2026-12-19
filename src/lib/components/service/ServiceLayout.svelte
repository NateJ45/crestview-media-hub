<script lang="ts">
	// The service page's frame (DESIGN.md "Service page"). From 1024px: a column at the left, the
	// middle, and from 1280px the panel at the right while it is open, which pushes the middle
	// narrower. Below 1024px one view at a time: `view` says whether the chosen one lives in the
	// column or the middle, and `pick` is the row that changes it.
	import type { Snippet } from 'svelte';
	import ServicePanel from './ServicePanel.svelte';
	import { servicePanel } from './service-panel.svelte.js';

	let {
		view,
		pick,
		left,
		tabs,
		middle
	}: {
		view: 'left' | 'middle';
		pick?: Snippet;
		/** Without it (a date with nothing on it) the middle takes the width. */
		left?: Snippet;
		/** Order or Teams, over the middle from 1024px (below that `pick` does it). */
		tabs?: Snippet;
		middle: Snippet;
	} = $props();
</script>

{#if pick}<div class="pick">{@render pick()}</div>{/if}

<div class="cols" class:side={servicePanel.open} class:bare={!left}>
	{#if left}<div class="left" class:on={view === 'left'}>{@render left()}</div>{/if}
	<div class="middle" class:on={view === 'middle'}>
		{#if tabs}<div class="tabs">{@render tabs()}</div>{/if}
		{@render middle()}
	</div>
	<ServicePanel />
</div>

<style>
	.pick {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
	}
	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
		gap: var(--gutter);
		min-width: 0;
	}
	.left,
	.middle {
		min-width: 0;
	}
	.middle {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-4);
	}
	@media (max-width: 1023.98px) {
		.left:not(.on),
		.middle:not(.on),
		.tabs {
			display: none;
		}
	}
	@media (min-width: 1024px) {
		.pick {
			display: none;
		}
		.cols {
			grid-template-columns: 17rem minmax(0, 1fr);
			column-gap: var(--s-6);
		}
		.cols.bare {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (min-width: 1280px) {
		.cols.side {
			grid-template-columns: 17rem minmax(0, 1fr) 22rem;
		}
		.cols.side.bare {
			grid-template-columns: minmax(0, 1fr) 22rem;
		}
	}
</style>
