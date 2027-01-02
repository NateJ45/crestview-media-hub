<script lang="ts">
	// The frame of every one-tap /go page (DESIGN.md "One-tap email link"): one question, or its
	// answer, said large; what it is about; one thing to press; then one quiet way on (sign in, or My
	// Schedule when this is their own browser and they are already signed in). There is no card: the
	// page is the card. A link never signs anyone in. When the answer comes back the heading takes
	// focus, so a keyboard, a screen reader and a phone scrolled to the button all land on it.
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';

	let {
		title,
		full,
		lede,
		done = false,
		answered = false,
		viewer = 'none',
		prompt = true,
		children
	}: {
		title: string;
		/** The date in full for a screen reader, when the title shortens it. */
		full?: string;
		lede?: string | null;
		/** The thing is done: a tick over the title. */
		done?: boolean;
		/** What is shown came back from a button on this page. */
		answered?: boolean;
		viewer?: 'same' | 'other' | 'none';
		/** Hide the quiet link when the page's own button already goes there. */
		prompt?: boolean;
		children?: Snippet;
	} = $props();

	let heading = $state<HTMLHeadingElement>();
	$effect(() => {
		if (answered && title) heading?.focus();
	});
</script>

<div class="go">
	<header class="say">
		{#if done}
			<span class="tick" aria-hidden="true"><Icon name="check" size={28} stroke={2.6} /></span>
		{/if}
		<h1 class="pub-display-2" tabindex="-1" bind:this={heading}>
			{title}{#if full}<span class="visually-hidden">{` (${full})`}</span>{/if}
		</h1>
		{#if lede}<p class="lede">{lede}</p>{/if}
	</header>
	{@render children?.()}
	{#if prompt}
		<!-- A quiet link, never a second button: the page's one action is its own (polish pass,
		     2026-12-05; as a full-width outlined button it outweighed the answer itself). -->
		<p class="foot">
			{#if viewer === 'same'}
				<a href="/my">Open My Schedule<Icon name="arrow-right" size={18} /></a>
			{:else}
				<a href="/sign-in?next=/my">
					Sign in to see all your Sundays<Icon name="arrow-right" size={18} />
				</a>
			{/if}
		</p>
	{/if}
</div>

<style>
	.go {
		display: flex;
		flex-direction: column;
		gap: var(--pub-stack-2);
		width: 100%;
		max-width: calc(40rem + 2 * var(--gutter));
		margin: 0 auto;
		min-width: 0;
		/* Clear the fixed corners at the top (as a public page's first block does), and a page's
		   docked ActionBar on the bottom edge: the Dock is not drawn on /go. */
		padding: calc(var(--topline-h) + var(--pub-section-tight)) var(--gutter)
			calc(var(--s-12) + var(--action-clear));
	}
	@media (max-width: 479.98px) {
		:global(.shell:has(header.top:not(.dark) :is(a.watch, a.edit))) .go {
			padding-top: calc(var(--topline-h) + var(--tap) + var(--pub-section-tight));
		}
	}
	.say {
		display: grid;
		justify-items: start;
		gap: var(--pub-stack-1);
		min-width: 0;
	}
	/* One question, so it is the biggest thing on the page and still leaves room for its answers. */
	h1 {
		font-size: var(--t-display);
		color: var(--pub-ink);
		overflow-wrap: break-word;
		scroll-margin-top: calc(var(--topline-h) + var(--s-6));
	}
	h1:focus {
		outline: none;
	}
	.lede {
		margin: 0;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
		text-wrap: pretty;
	}
	.tick {
		display: grid;
		place-items: center;
		width: var(--s-12);
		height: var(--s-12);
		border-radius: var(--r-pill);
		background: var(--okbg);
		color: var(--ok);
	}
	/* The tick is drawn, once, as the answer lands. */
	@media (prefers-reduced-motion: no-preference) {
		.tick :global(path) {
			stroke-dasharray: 32;
			animation: tick var(--dur-3) var(--dur-1) ease-out both;
		}
	}
	@keyframes tick {
		from {
			stroke-dashoffset: 32;
		}
	}
	.foot {
		margin: 0;
	}
	.foot a {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		font-weight: var(--w-semi);
		color: var(--acc);
		text-underline-offset: 3px;
	}
	/* The page's action bar. On a phone two buttons never share a line (a long second label
	   squeezed the answer onto two lines): the answer runs the full width by the thumb, the other
	   way sits above it. From 1024px the answer is the column's full width, not a small button out
	   on the right. */
	@media (max-width: 1023.98px) {
		.go :global(.ab:not(.solo) .row) {
			flex-wrap: wrap;
		}
		.go :global(.ab:not(.solo) .row > .btn) {
			flex: 1 1 0;
		}
		.go :global(.ab:not(.solo) .row > .btn:last-child) {
			flex: 1 0 100%;
		}
	}
	@media (min-width: 1024px) {
		.go :global(.ab.inline) {
			grid-template-columns: minmax(0, 1fr);
		}
		.go :global(.ab.inline .row) {
			grid-column: 1;
		}
		.go :global(.ab.inline .row > .btn:last-child) {
			flex: 1 1 0;
		}
	}
</style>
