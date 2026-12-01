<script lang="ts">
	// One row of a settings page (DESIGN.md "Settings sections"): the section's title and a line
	// of help on the left third, its fields or rows in a card on the right. From 52rem of page
	// width (a container query on `.settings`, the wrapper every settings page puts round its
	// sections) the two sit side by side, so the page is wide and short; narrower the title
	// sits over the card. Put sections inside `<div class="settings">`.
	import type { Snippet } from 'svelte';
	import IconTile from './IconTile.svelte';
	import Card from './Card.svelte';

	let {
		id,
		title,
		help,
		sem,
		tour,
		pad = 'md',
		extra,
		children
	}: {
		/** Anchor for links into the page (`#notifications`); the heading id is `<id>-h`. */
		id: string;
		title: string;
		help?: string;
		/** A key of `src/lib/semantics.ts` for the small icon tile beside the title. */
		sem?: string;
		tour?: string;
		pad?: 'md' | 'lg' | 'flush';
		/** Under the help line, beside the card from 52rem (a link, a state word). */
		extra?: Snippet;
		children: Snippet;
	} = $props();
</script>

<section class="sset" {id} aria-labelledby="{id}-h" data-tour={tour}>
	<div class="head">
		<h2 id="{id}-h">
			{#if sem}<IconTile {sem} size="sm" />{/if}
			<span>{title}</span>
		</h2>
		{#if help}<p class="help">{help}</p>{/if}
		{@render extra?.()}
	</div>
	<Card {pad}>{@render children()}</Card>
</section>

<style>
	:global(.settings) {
		container: settings / inline-size;
		display: grid;
		gap: var(--s-6);
		min-width: 0;
	}
	.sset {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
		scroll-margin-top: calc(var(--rail-top, 0px) + var(--s-4));
	}
	.head {
		display: grid;
		gap: var(--s-1);
		align-content: start;
		min-width: 0;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
		font-size: var(--t-md);
		line-height: 1.3;
	}
	.help {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		max-width: 40ch;
	}
	@container settings (min-width: 52rem) {
		.sset {
			grid-template-columns: minmax(13rem, 18rem) minmax(0, 1fr);
			gap: var(--s-6);
		}
		.head {
			position: sticky;
			top: calc(var(--rail-top, 0px) + var(--s-4));
			padding-top: var(--s-3);
		}
		h2 {
			font-size: var(--t-lg);
		}
	}
</style>
