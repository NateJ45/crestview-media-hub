<script lang="ts">
	// An editor drawn inside a `ListPane` (the brand kit): the pane's detail side is a plain
	// box, so the header, the action bar and the form would touch. This gives them the same
	// one-gutter rhythm a page gets from `page-wrap`. DESIGN.md "List pane".
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="ps">{@render children()}</div>

<style>
	.ps {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
	}
</style>
