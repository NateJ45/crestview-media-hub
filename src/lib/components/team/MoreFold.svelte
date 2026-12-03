<script lang="ts">
	// Everything that can wait, folded under "More": a plain disclosure that works without
	// scripts. The line beside the word says what is inside.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';

	let {
		note,
		open = false,
		children
	}: { note: string; open?: boolean; children: Snippet } = $props();
</script>

<details class="extra" {open}>
	<summary data-tour="more-fold">
		<span class="sum-title">More</span>
		<span class="sum-note">{note}</span>
		<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
	</summary>
	{@render children()}
</details>

<style>
	.extra summary {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		min-height: var(--btn-h-lg);
		padding: var(--s-3) var(--card-pad);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: inset 0 0 0 1px var(--ln);
		cursor: pointer;
		list-style: none;
	}
	.extra summary::-webkit-details-marker {
		display: none;
	}
	.extra summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.sum-title {
		font-weight: 700;
	}
	.sum-note {
		flex: 1 1 12rem;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.chev {
		display: inline-flex;
		color: var(--ink3);
		transition: rotate var(--dur-1) var(--press);
		rotate: 90deg;
	}
	.extra[open] .chev {
		rotate: -90deg;
	}
	.extra[open] summary {
		margin-bottom: var(--gutter);
	}
	@media (prefers-reduced-motion: reduce) {
		.chev {
			transition: none;
		}
	}
</style>
