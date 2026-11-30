<script lang="ts">
	// A fold for the parts of a long page that are not read every visit (Rota health's planning
	// cards): one headed row that opens in place, native <details> so the keyboard works. The
	// inside is a dashboard grid, so cards keep their spans.
	import type { Snippet } from 'svelte';

	let {
		title,
		open = false,
		class: extra = '',
		children
	}: { title: string; open?: boolean; class?: string; children: Snippet } = $props();
</script>

<details class="fold {extra}" {open}>
	<summary>{title}</summary>
	<div class="dash">{@render children()}</div>
</details>

<style>
	.fold {
		min-width: 0;
	}
	summary {
		display: flex;
		align-items: center;
		min-height: 52px;
		padding: 0 var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
		font-weight: 700;
		cursor: pointer;
	}
	.fold[open] summary {
		margin-bottom: var(--gutter);
	}
	summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
</style>
