<script lang="ts">
	// A list of rows inside a flush card: each item a padded stack with a rule between them.
	// Items are the page's own <li> (so they can animate), styled from here.
	import type { Snippet } from 'svelte';

	let { label, children }: { label?: string; children: Snippet } = $props();
</script>

<ul class="rows" aria-label={label}>
	{@render children()}
</ul>

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rows > :global(li) {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.rows > :global(li:first-child) {
		border-top: 0;
	}
</style>
