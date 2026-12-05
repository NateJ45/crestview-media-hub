<script lang="ts">
	// A numbered section heading for a page done in order ("1 The Sunday you want to give",
	// "2 Who could take it"): the number in a small ring, the words beside it. The number is
	// part of the heading's name for a screen reader ("Step 1: ..."). DESIGN.md "Swap a Sunday".
	import type { Snippet } from 'svelte';

	let { n, id, children }: { n: number; id?: string; children: Snippet } = $props();
</script>

<h2 class="step" {id}>
	<span class="num" aria-hidden="true">{n}</span>
	<span><span class="visually-hidden">Step {n}: </span>{@render children()}</span>
</h2>

<style>
	.step {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	.num {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--s-6);
		height: var(--s-6);
		border-radius: var(--r-pill);
		box-shadow: var(--ring-2);
		color: var(--ink2);
		font-family: var(--font-num);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
</style>
