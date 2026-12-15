<script lang="ts">
	// A section that is one tidy bar on a phone and the whole thing from 900px. The bar names
	// it and says in a few words what is inside; a tap opens it in place. On a wide screen the
	// bar is gone and the content shows as usual, so nothing is hidden where there is room.
	// The bar is a quiet row on the page between two hairlines, not a card of its own (2026-12-03
	// layout pass): a few folds in a column read as one list of what else there is.
	// Hidden content is display:none, so the tours skip a step that points inside a closed fold.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';

	let {
		title,
		figure = '',
		open = $bindable(false),
		id,
		tour,
		class: extra = '',
		fill = false,
		children
	}: {
		title: string;
		/** A few words or a number beside the title: what is inside. */
		figure?: string;
		open?: boolean;
		id?: string;
		/** A `data-tour` key for the whole section (the bar on a phone, the content when wide). */
		tour?: string;
		class?: string;
		/** From 1024px the fold and the card inside fill the grid cell, so a row of cards ends on one line. */
		fill?: boolean;
		children: Snippet;
	} = $props();

	const uid = $props.id();
	const bodyId = $derived(`${id ?? 'fold-' + uid}-body`);
</script>

<div class="fold {extra}" class:open class:fill {id} data-tour={tour}>
	<button
		type="button"
		class="bar"
		aria-expanded={open}
		aria-controls={bodyId}
		onclick={() => (open = !open)}
	>
		<span class="t">{title}</span>
		{#if figure}<span class="f">{figure}</span>{/if}
		<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
	</button>
	<div class="body" id={bodyId}>
		{@render children()}
	</div>
</div>

<style>
	.bar {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: 52px;
		padding: var(--s-2) var(--s-1);
		border: 0;
		border-block: var(--ring-w-1) solid var(--ln);
		border-radius: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-semi);
		text-align: left;
		cursor: pointer;
		transition: background-color var(--dur-1) var(--press);
	}
	.bar:active {
		background: var(--sf2);
	}
	@media (hover: hover) {
		.bar:hover .t {
			text-decoration: underline;
		}
	}
	.bar:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.t {
		flex: 1;
		min-width: 0;
	}
	.f {
		flex: none;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.chev {
		flex: none;
		display: inline-flex;
		color: var(--ink3);
		transition: transform var(--dur-2) var(--press);
	}
	.open .chev {
		transform: rotate(90deg);
	}
	.body {
		display: none;
		margin-top: var(--s-3);
	}
	.open .body {
		display: block;
	}
	/* The bar already names the card inside it, so the card's own header (a second, same title) waits for the wide layout. */
	@media (max-width: 1023.98px) {
		.body > :global(.card > .ch:not(:has(.ch-link, .ch-action))) {
			display: none;
		}
	}
	/* Room for it all: no bar, always open. */
	@media (min-width: 1024px) {
		.bar {
			display: none;
		}
		/* Cards in one row of the grid end on one line: the fold fills its cell and so does its card. */
		.fold.fill {
			display: flex;
			flex-direction: column;
			min-width: 0;
		}
		.body {
			display: block;
			margin-top: 0;
		}
		.fill .body {
			display: flex;
			flex-direction: column;
			flex: 1;
			min-width: 0;
		}
		.fill .body > :global(*) {
			flex: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chev,
		.bar {
			transition: none;
		}
	}
</style>
