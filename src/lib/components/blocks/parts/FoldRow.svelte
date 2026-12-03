<script lang="ts">
	// A block folded behind one ruled row (native details, so keyboard and screen readers work
	// with no script). The row's title is the block's own heading, drawn as an h2 inside the
	// summary; the block's inner heading is hidden so it is not said twice. Closed by default.
	// A link to an anchor inside it (/learn#creative, #learn-sound) opens it first: on load, on
	// a hash change and after a client-side navigation. Adjacent rows stack as one list.
	import { onMount, type Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';

	let { title, children }: { title: string; children: Snippet } = $props();
	let el = $state<HTMLDetailsElement>();

	function openFor(hash: string) {
		if (!el || hash.length < 2) return;
		let target: Element | null = null;
		try {
			target = document.getElementById(decodeURIComponent(hash.slice(1)));
		} catch {
			return;
		}
		if (!target || !el.contains(target)) return;
		if (!el.open) el.open = true;
		target.scrollIntoView();
	}

	onMount(() => openFor(location.hash));
	afterNavigate(() => openFor(location.hash));
</script>

<svelte:window onhashchange={() => openFor(location.hash)} />

<details class="fold pub-fold" bind:this={el}>
	<summary>
		<h2 class="fold-h pub-title">{title}</h2>
		<span class="mark" aria-hidden="true"></span>
	</summary>
	<div class="body">{@render children()}</div>
</details>

<style>
	.fold {
		/* Rows sit a little inside the column so the open tint has room; text stays aligned. */
		position: relative;
		margin-inline: calc(-1 * var(--s-4));
		border-radius: var(--r-lg);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	/* Straight 1px separators (pseudo-elements, so the rounded row never curves them). */
	.fold::before,
	.fold:not(:has(+ .fold))::after {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: 1px;
		background: var(--pub-rule);
		pointer-events: none;
	}
	.fold::after {
		inset: auto 0 0;
	}
	@media (hover: hover) {
		.fold:not([open]):hover {
			background: color-mix(in srgb, var(--pub-tint) 55%, transparent);
		}
	}
	.fold:not([open]):has(summary:focus-visible) {
		background: color-mix(in srgb, var(--pub-tint) 55%, transparent);
	}
	.fold[open] {
		background: var(--pub-tint);
	}
	.fold[open]::before,
	.fold[open]::after,
	:global(.pub-fold[open] + .pub-fold)::before {
		opacity: 0;
	}
	/* Stacked rows read as one list: cancel the page's big gap between blocks. */
	:global(.pub-fold + .pub-fold) {
		margin-top: calc(-1 * var(--pub-section));
	}
	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		min-height: 3.5rem;
		padding: var(--s-4);
		cursor: pointer;
		list-style: none;
		color: var(--pub-ink);
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:focus-visible {
		outline: 3px solid var(--focus, var(--acc));
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	@media (pointer: coarse) {
		summary {
			min-height: 3.75rem;
		}
	}
	.fold-h {
		margin: 0;
	}
	.mark {
		position: relative;
		flex: none;
		width: 18px;
		height: 18px;
	}
	.mark::before,
	.mark::after {
		content: '';
		position: absolute;
		inset: var(--s-2) 0 auto;
		height: 2px;
		border-radius: var(--r-hair);
		background: var(--pub-ink);
	}
	.mark::after {
		transform: rotate(90deg);
	}
	.mark {
		transition: transform var(--dur-2) var(--ease-out);
	}
	.fold[open] .mark {
		transform: rotate(45deg);
	}
	.body {
		padding: var(--s-2) var(--s-4) var(--s-8);
	}
	/* The row already says the heading: keep it for structure, show only the words under it. */
	.body :global(.sh .title) {
		display: none;
	}
	.body :global(.sh:not(:has(.lede)):not(:has(.link))) {
		display: none;
	}
	.body :global(.block) {
		margin-bottom: 0;
	}
	@supports (interpolate-size: allow-keywords) {
		.fold {
			interpolate-size: allow-keywords;
		}
		.fold::details-content {
			block-size: 0;
			overflow: clip;
			transition:
				block-size var(--dur-2) var(--ease-out),
				content-visibility var(--dur-2) allow-discrete;
		}
		.fold[open]::details-content {
			block-size: auto;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.fold::details-content,
		.fold,
		.mark {
			transition: none;
		}
	}
</style>
