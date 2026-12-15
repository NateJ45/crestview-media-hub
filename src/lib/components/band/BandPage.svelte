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
	/* Forms and answers keep a reading measure; lists and cards stay edge to edge. */
	.band-page :global(.band-form-col) {
		display: grid;
		gap: var(--s-4);
		max-width: var(--measure-form);
	}
	.band-page :global(.band-list:empty) {
		display: none;
	}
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
	/* Seats and jobs (2026-12-10): the role and who holds it side by side in two aligned columns,
	   one hairline between rows, a 44px row, so a wide card reads down a column instead of across
	   the width. */
	.band-page :global(.band-split) {
		display: grid;
		grid-template-columns: minmax(0, 11rem) minmax(0, 1fr);
		column-gap: var(--s-4);
	}
	.band-page :global(.band-split > li) {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
		align-items: center;
		min-height: var(--row-table);
		padding-block: var(--s-1);
	}
	.band-page :global(.band-split > li + li) {
		border-top: 1px solid var(--ln);
	}
	.band-page :global(.band-split .band-you) {
		font-weight: var(--w-semi);
	}
	.band-page :global(.band-dim) {
		color: var(--ink2);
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
		color: var(--ink2);
	}
	.band-page :global(.band-facts dd) {
		margin: 0;
	}
	.band-page :global(.band-inline) {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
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
