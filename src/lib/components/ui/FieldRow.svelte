<script lang="ts">
	// Two or three short fields on one line when there is room, stacked when there is not.
	// Only for short choices that belong together (Services and Most Sundays a month); words
	// and addresses keep a line of their own.
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="frow">{@render children()}</div>

<style>
	.frow {
		display: grid;
		gap: var(--s-5) var(--s-4);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
		align-items: start;
		min-width: 0;
	}
</style>
