<script lang="ts">
	// All content's layout (DESIGN.md "All content"): the group cards flow into as many columns
	// as fit (two on a laptop, three on a wide screen), each card kept whole, so the map of
	// everything editable reads in about one screen instead of one long scroll. Reading and tab
	// order go down a column, then the next, which is the order on screen.
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="cm">{@render children()}</div>

<style>
	.cm {
		columns: 26rem; /* raw-ok: the narrowest a card's two-line rows stay comfortable */
		column-gap: var(--gutter);
	}
	.cm > :global(*) {
		break-inside: avoid;
		margin-bottom: var(--gutter);
	}
</style>
