<script lang="ts">
	// The shape of a form page: a readable column (720px, or 960px with `wide`), fields in
	// groups, and a row of buttons at the end with the one primary first. Put it inside your own
	// <form method="post" use:enhance>. Use the plain
	// `.form-row` class for two short fields side by side from 640px.
	import type { Snippet } from 'svelte';

	let {
		wide = false,
		title,
		lede,
		children,
		actions,
		sticky = false,
		tour
	}: {
		/** A `data-tour` key (#lib/tours). */
		tour?: string;
		wide?: boolean;
		/** A heading for the group of fields (an h2). */
		title?: string;
		lede?: string;
		children: Snippet;
		/** The buttons: one primary, then the quiet ones. */
		actions?: Snippet;
		/** In a scrolling sheet: the buttons stay at its foot, so the submit is never off-screen. */
		sticky?: boolean;
	} = $props();
</script>

<div class="fl" class:measure={!wide} class:measure-wide={wide} data-tour={tour}>
	{#if title || lede}
		<div class="head">
			{#if title}<h2>{title}</h2>{/if}
			{#if lede}<p>{lede}</p>{/if}
		</div>
	{/if}
	<div class="fields">{@render children()}</div>
	{#if actions}<div class="actions" class:sticky>{@render actions()}</div>{/if}
</div>

<style>
	.fl {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	.head h2 {
		font-size: var(--t-md);
		font-weight: 650;
		line-height: 1.3;
	}
	.head p {
		margin-top: var(--s-1);
		color: var(--ink3);
	}
	.fields {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	.fields :global(.form-row) {
		display: grid;
		gap: var(--s-5);
	}
	@media (min-width: 640px) {
		.fields :global(.form-row) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.actions.sticky {
		position: sticky;
		bottom: calc(-1 * var(--s-5));
		z-index: 1;
		margin-inline: calc(-1 * var(--s-5));
		padding: var(--s-3) var(--s-5);
		background: var(--sf);
	}
	@media (max-width: 479px) {
		.actions > :global(*) {
			flex: 1 1 100%;
		}
	}
</style>
