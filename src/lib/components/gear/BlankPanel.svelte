<script lang="ts">
	// An empty state that fills what is left of the panel (docs/DESIGN.md "Gear and panic cards"):
	// one card as tall as the window allows, its `EmptyState` in the middle, so a page with
	// nothing in it yet is never a small box over a blank area.
	import type { Snippet } from 'svelte';
	import { fitFrame } from '#lib/fit-frame.js';

	let { children }: { children: Snippet } = $props();
</script>

<div class="blank" use:fitFrame>
	{@render children()}
</div>

<style>
	.blank {
		min-height: var(--fit-h, auto);
		display: grid;
		place-items: center;
		padding: var(--s-8) var(--s-5);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
</style>
