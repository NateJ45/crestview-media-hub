<script lang="ts">
	// "See all levels": a quiet 44px toggle that opens the ten-level ladder under the level card.
	import LevelLadder from './LevelLadder.svelte';

	let { level }: { level: number } = $props();
</script>

<details class="levels">
	<summary>See all levels</summary>
	<LevelLadder {level} />
</details>

<style>
	.levels {
		margin-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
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
	.levels[open] > summary::after {
		transform: rotate(-135deg);
	}
	summary:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	@media (prefers-reduced-motion: reduce) {
		summary::after {
			transition: none;
		}
	}
</style>
