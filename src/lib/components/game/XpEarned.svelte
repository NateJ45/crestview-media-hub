<script lang="ts">
	// "+N XP": a small chip that rises in once when something you did earned XP. Always a word
	// beside the icon. Only ever a gain; there is no counterpart for a quiz not passed.
	import Icon from '../Icon.svelte';
	import { rise } from '#lib/motion.js';

	let { points, note = '' }: { points: number; note?: string } = $props();
</script>

{#if points > 0}
	<span class="chip" in:rise={{ duration: 220 }}>
		<Icon name="bolt" size={14} stroke={2.6} />
		+{points} XP{#if note}<small>{note}</small>{/if}
	</span>
{/if}

<style>
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		align-self: flex-start;
		padding: var(--s-h) var(--s-3);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--game-gold) 14%, var(--sf));
		color: var(--game-gold);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	small {
		margin-left: var(--s-1);
		font-weight: var(--w-medium);
		color: var(--ink2);
	}
</style>
