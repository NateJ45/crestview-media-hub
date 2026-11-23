<script lang="ts">
	// A worded disclosure ("Edit the goal", "Add a decision"): a native details element whose
	// summary looks like a small secondary button with a chevron. Keyboard and screen readers
	// get the browser's own behaviour.
	import type { Snippet } from 'svelte';

	let {
		label,
		open = false,
		children
	}: { label: string; open?: boolean; children: Snippet } = $props();
</script>

<details class="disclose" {open}>
	<summary>{label}</summary>
	<div class="body">{@render children()}</div>
</details>

<style>
	.disclose {
		min-width: 0;
	}
	.disclose[open] {
		flex: 1 1 100%;
	}
	summary {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h-sm);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		box-shadow: inset 0 0 0 1px var(--ln2);
		color: var(--acc);
		font-weight: 600;
		font-size: var(--t-sm);
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary::after {
		content: '';
		width: 7px;
		height: 7px;
		margin-left: var(--s-2);
		border-right: 2px solid currentColor;
		border-bottom: 2px solid currentColor;
		transform: translateY(-2px) rotate(45deg);
	}
	.disclose[open] > summary::after {
		transform: translateY(2px) rotate(-135deg);
	}
	.body {
		margin-top: var(--s-3);
	}
</style>
