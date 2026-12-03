<script lang="ts">
	// The shape of a form page: a readable column (720px, or 960px with `wide`), fields in
	// groups, and a row of buttons at the end with the one primary first. Put it inside your own
	// <form method="post" use:enhance>. Use the plain
	// `.form-row` class for two short fields side by side from 640px.
	// `more` (with `moreTitle`, default "More about you") is a quiet group of optional fields
	// after the main ones and before the buttons: a hairline, a small heading with "Optional"
	// beside it, then the fields at the same gap.
	import type { Snippet } from 'svelte';

	let {
		wide = false,
		title,
		lede,
		children,
		actions,
		more,
		moreTitle = 'More about you',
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
		/** Optional fields, drawn as a quiet group under the main ones. */
		more?: Snippet;
		moreTitle?: string;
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
	{#if more}
		<section class="more">
			<h3>{moreTitle}<span class="opt">Optional</span></h3>
			<div class="fields">{@render more()}</div>
		</section>
	{/if}
	{#if actions}<div class="actions" class:sticky>{@render actions()}</div>{/if}
</div>

<style>
	/* Centred in whatever holds it: a form page is full width or centred, never a column stuck
	   to the left of the panel. */
	.fl {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
		margin-inline: auto;
	}
	.head h2 {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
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
	.more {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		padding-top: var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.more h3 {
		font-size: var(--t-base);
		font-weight: var(--w-bold);
	}
	.opt {
		margin-left: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		color: var(--ink3);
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
	@media (max-width: 479.98px) {
		.actions > :global(*) {
			flex: 1 1 100%;
		}
	}
</style>
