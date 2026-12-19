<script lang="ts">
	// The frame for every one-tap /go page: a simple centred column on the public site,
	// one lead card, then one calm prompt to sign in (or, if this is their own browser and
	// they are already signed in, the way to My Sundays). A link never signs anyone in.
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';

	let {
		viewer = 'none',
		prompt = true,
		children
	}: {
		viewer?: 'same' | 'other' | 'none';
		/** Hide the foot prompt when the page's own lead already is the sign-in button. */
		prompt?: boolean;
		children: Snippet;
	} = $props();
</script>

<div class="go">
	{@render children()}
	{#if prompt}
		<!-- A quiet link, never a second button: the page's one action is the card's own (polish
		     pass, 2026-12-05; as a full-width outlined button it outweighed the answer itself). -->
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
		gap: var(--s-6);
		width: 100%;
		max-width: 40rem;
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
	.foot {
		margin: 0;
		text-align: center;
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
	   way sits above it. From 1024px the answer is the card's full width under it, not a small
	   button out on the right. */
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
