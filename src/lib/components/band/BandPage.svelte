<script lang="ts">
	// The frame of every band page in the Worship workspace: the page column plus the few layout
	// classes the band pages share (lists with an action each, fact rows, chips). One place for them,
	// so the pages carry no page-local CSS (the ui budget). Tokens only.
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="page-wrap page-col band-page">
	{@render children()}
</div>

<style>
	.band-page :global(.band-list),
	.band-page :global(.band-split),
	.band-page :global(.band-chips) {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.band-page :global(.band-list) {
		display: grid;
		gap: var(--s-3);
	}
	.band-page :global(.band-list > li) {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.band-page :global(.band-split) {
		display: grid;
		gap: var(--s-2);
	}
	.band-page :global(.band-split > li) {
		display: flex;
		justify-content: space-between;
		gap: var(--s-4);
	}
	.band-page :global(.band-dim) {
		color: var(--ink-2, inherit);
	}
	.band-page :global(.band-lead) {
		margin: 0 0 var(--s-3);
		font-size: var(--t-md);
	}
	.band-page :global(.band-state),
	.band-page :global(.band-note) {
		margin: 0 0 var(--s-3);
	}
	.band-page :global(.band-facts) {
		display: grid;
		gap: var(--s-2);
		margin: 0 0 var(--s-3);
	}
	.band-page :global(.band-facts > div) {
		display: flex;
		gap: var(--s-3);
	}
	.band-page :global(.band-facts dt) {
		min-width: 6rem;
		color: var(--ink-2, inherit);
	}
	.band-page :global(.band-facts dd) {
		margin: 0;
	}
	.band-page :global(.band-inline) {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.band-page :global(.band-sheet),
	.band-page :global(.band-swap) {
		margin-top: var(--s-4);
		display: grid;
		gap: var(--s-3);
	}
	.band-page :global(.band-chips) {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.band-page :global(.band-chips > li) {
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-pill);
	}
	.band-page :global(.band-wants) {
		border: 0;
		padding: 0;
		margin: 0;
		display: grid;
		gap: var(--s-2);
	}
</style>
