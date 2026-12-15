<script lang="ts">
	// A grid of cards that always ends square: two columns from 1024px, three from 1280px (two at Large text), and
	// the last card takes whatever is left of its row, so a month of four or five days never
	// ends on a lone card beside a hole (DESIGN.md "Full rota"). The children are the cards.
	import type { Snippet } from 'svelte';

	let { label, children }: { label: string; children: Snippet } = $props();
</script>

<div class="grid" role="group" aria-label={label}>{@render children()}</div>

<style>
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		min-width: 0;
	}
	.grid > :global(*) {
		min-width: 0;
	}
	@media (min-width: 1024px) and (max-width: 1279.98px) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.grid > :global(:last-child:nth-child(odd)) {
			grid-column: 1 / -1;
		}
	}
	@media (min-width: 1280px) {
		.grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.grid > :global(:last-child:nth-child(3n + 1)) {
			grid-column: 1 / -1;
		}
		.grid > :global(:last-child:nth-child(3n + 2)) {
			grid-column: span 2;
		}
	}
	/* Large text keeps two columns on a wide screen: three would cut every name short. */
	@media (min-width: 1280px) {
		:global([data-text='large']) .grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		:global([data-text='large']) .grid > :global(:last-child:nth-child(3n + 1)),
		:global([data-text='large']) .grid > :global(:last-child:nth-child(3n + 2)) {
			grid-column: auto;
		}
		:global([data-text='large']) .grid > :global(:last-child:nth-child(odd)) {
			grid-column: 1 / -1;
		}
	}
</style>
