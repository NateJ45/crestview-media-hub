<script lang="ts">
	// The frame for every one-tap /go page: a simple centred column on the public site,
	// one lead card, then one calm prompt to sign in (or, if this is their own browser and
	// they are already signed in, the way to My Sundays). A link never signs anyone in.
	import type { Snippet } from 'svelte';
	import { Button } from '#lib/components/ui/index.js';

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
		<div class="foot">
			{#if viewer === 'same'}
				<Button variant="secondary" full href="/my">Open My Sundays</Button>
			{:else}
				<Button variant="secondary" full href="/sign-in?next=/my">
					Sign in to see all your Sundays
				</Button>
			{/if}
		</div>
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
		/* A page's docked ActionBar is fixed to the bottom edge on a phone: stay clear of it. */
		padding: var(--s-6) var(--gutter) calc(var(--s-12) + var(--action-clear));
	}
	.foot {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
</style>
