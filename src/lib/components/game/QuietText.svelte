<script lang="ts">
	// One calm sentence for an empty or early state on the Progress page (no badge yet, no XP yet).
	// Plain secondary text, never red; a Fold that follows it gets a gap.
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<p class="quiet">{@render children()}</p>

<style>
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.quiet + :global(.fold) {
		margin-top: var(--s-3);
	}
</style>
