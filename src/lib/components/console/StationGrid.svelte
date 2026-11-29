<script lang="ts">
	// The grid the station panels sit in (one service's stations), with the confirmation rail above
	// it when there is one. Panels are at least 15rem wide and never stretch to each other's height.
	import type { Snippet } from 'svelte';

	let { rail, children }: { rail?: Snippet; children: Snippet } = $props();
</script>

{#if rail}<div class="rail">{@render rail()}</div>{/if}
<ul class="stations">{@render children()}</ul>

<style>
	.rail {
		margin-bottom: var(--s-4);
	}
	.stations {
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
		align-items: start;
	}
</style>
