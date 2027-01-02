<script lang="ts">
	// A page that is one sheet of paper: the print version of a sent order (/go/order), and the note it
	// leaves when the link has run out. It sits outside the public frame (no corners, no footer), so it
	// brings its own paper: without it the ink lay straight on the navy page behind and could not be
	// read (2027-01-02). Printed, the sheet is the page, and OrderPrint sets black ink in either look.
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<main class="desk">
	<div class="paper">{@render children()}</div>
</main>

<style>
	.desk {
		display: grid;
		align-content: start;
		justify-items: center;
		min-height: 100svh;
		padding: var(--pub-panel-inset);
	}
	.paper {
		width: 100%;
		max-width: 52rem;
		min-width: 0;
		border-radius: var(--r-xl);
		background: var(--card);
		color: var(--ink);
	}
	@media (min-width: 720px) {
		.desk {
			padding-block: var(--s-10);
		}
		.paper {
			padding-block: var(--s-4);
			box-shadow: var(--e-3);
		}
	}
	@media print {
		.desk {
			display: block;
			min-height: 0;
			padding: 0;
		}
		.paper {
			max-width: none;
			padding: 0;
			border-radius: 0;
			background: none;
			box-shadow: none;
		}
	}
</style>
