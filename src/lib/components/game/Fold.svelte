<script lang="ts">
	// A section that is always open on a wide screen and folds on a phone (so the Progress page
	// stays short there): a native details, open on the server, closed on mount when narrow. The
	// summary only shows on a phone; every control inside stays keyboard reachable when open.
	import { onMount } from 'svelte';
	import type { Snippet } from 'svelte';

	let { label, children }: { label: string; children: Snippet } = $props();
	let open = $state(true);
	onMount(() => {
		if (matchMedia('(max-width: 47.99rem)').matches) open = false;
	});
</script>

<details class="fold" bind:open>
	<summary>{label}</summary>
	{@render children()}
</details>

<style>
	summary {
		display: none;
	}
	@media (max-width: 719.98px) {
		summary {
			display: flex;
			align-items: center;
			min-height: 44px;
			font-weight: var(--w-bold);
			color: var(--acc);
			cursor: pointer;
			list-style: none;
		}
		summary::-webkit-details-marker {
			display: none;
		}
		summary::after {
			content: '';
			margin-left: auto;
			width: 8px;
			height: 8px;
			border-right: 2px solid currentColor;
			border-bottom: 2px solid currentColor;
			transform: rotate(45deg);
			transition: transform var(--dur-2) var(--ease-out);
		}
		.fold[open] > summary::after {
			transform: rotate(-135deg);
		}
		summary:focus-visible {
			outline: 3px solid var(--sky);
			outline-offset: 2px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		summary::after {
			transition: none;
		}
	}
</style>
