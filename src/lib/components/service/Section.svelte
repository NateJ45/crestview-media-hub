<script lang="ts">
	// One section of the service page's left column (Times, Shoots, Files, Notes): a heading that
	// folds the section from 1024px, its own Add button, and what is in it. Below 1024px the page
	// shows one section at a time, always open, and the view menu above carries the same Add button
	// (`+page.svelte`), so the heading row is not drawn there.
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { IconButton } from '#lib/components/ui/index.js';

	let {
		id,
		title,
		count = '',
		shown,
		folded = $bindable(false),
		add,
		children
	}: {
		id: string;
		title: string;
		/** A small figure beside the heading ("2"). */
		count?: string;
		/** The view a phone or tablet is on. */
		shown: boolean;
		folded?: boolean;
		/** The section's Add button; left out for someone who may not add here. */
		add?: { label: string; onselect: () => void } | null;
		children: Snippet;
	} = $props();
</script>

<section id="sec-{id}" class="sec" class:shown class:folded aria-labelledby="sec-{id}-h">
	<div class="head">
		<h2 id="sec-{id}-h">
			<button
				type="button"
				aria-expanded={!folded}
				aria-controls="sec-{id}-b"
				onclick={() => (folded = !folded)}
			>
				<span class="chev" class:down={!folded}><Icon name="chevron" size={16} /></span>
				{title}
				{#if count}<span class="n">{count}</span>{/if}
			</button>
		</h2>
		{#if add}<IconButton icon="plus" label={add.label} onclick={add.onselect} />{/if}
	</div>
	<div class="body" id="sec-{id}-b">{@render children()}</div>
</section>

<style>
	.sec {
		min-width: 0;
		scroll-margin-top: calc(var(--rail-h) + var(--s-4));
		container-type: inline-size;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-height: var(--row-table);
	}
	h2 {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	button {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--row-table);
		padding: 0;
		border: 0;
		background: none;
		color: var(--ink);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	button:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
		border-radius: var(--r-xs);
	}
	.n {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.chev {
		display: inline-grid;
		color: var(--ink3);
		transition: transform var(--dur-move);
	}
	.chev.down {
		transform: rotate(90deg);
	}
	@media (max-width: 1023.98px) {
		.sec:not(.shown),
		.head {
			display: none;
		}
	}
	@media (min-width: 1024px) {
		.sec {
			border-top: 1px solid var(--ln);
			padding-block: var(--s-1) var(--s-3);
		}
		.sec:first-child {
			border-top: 0;
		}
		.folded {
			padding-bottom: var(--s-1);
		}
		.folded .body {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chev {
			transition: none;
		}
	}
</style>
