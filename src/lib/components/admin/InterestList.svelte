<script lang="ts">
	// "Would like to try" on a person's page: one row per invitation they said "I'm interested"
	// to. The name, the "Asked ... ago" line and the one action share the card body's left edge,
	// the same edge as the card's header icon. The action is a quiet Button (40px, 44px on touch)
	// whose label sits on that edge. The page supplies the action, so its form and capability
	// check stay in the page.
	import type { Snippet } from 'svelte';

	let {
		items,
		action
	}: {
		items: { id: number; name: string; meta: string; handled: boolean }[];
		/** The row's action (a form with a quiet Button); not drawn once the row is handled. */
		action?: Snippet<[{ id: number }]>;
	} = $props();
</script>

<ul class="rows">
	{#each items as it (it.id)}
		<li class="row">
			<span class="name">{it.name}</span>
			<span class="meta">{it.meta}</span>
			{#if action && !it.handled}
				<span class="act">{@render action({ id: it.id })}</span>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-4);
	}
	.row {
		display: grid;
		justify-items: start;
		gap: var(--s-1);
		min-width: 0;
	}
	.name {
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		color: var(--ink);
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* The quiet button's own padding would indent its label from the text above it. */
	.act {
		margin-top: var(--s-1);
		margin-inline-start: calc(var(--s-4) * -1);
	}
	.act :global(.btn) {
		min-height: 40px;
	}
	@media (pointer: coarse) {
		.act :global(.btn) {
			min-height: 44px;
		}
	}
</style>
