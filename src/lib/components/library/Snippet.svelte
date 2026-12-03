<script lang="ts">
	// Search words marked in their context. The text arrives split into pieces and is drawn as
	// text: never {@html}.
	import type { Piece } from '#lib/library.js';

	let { pieces }: { pieces: Piece[] } = $props();
</script>

<span class="snip">
	{#each pieces as p, i (i)}{#if p.hit}<mark>{p.text}</mark>{:else}{p.text}{/if}{/each}
</span>

<style>
	.snip {
		overflow-wrap: anywhere;
	}
	mark {
		background: var(--warnbg);
		color: var(--ink);
		font-weight: var(--w-bold);
		border-radius: var(--r-hair);
		padding: 0 1px;
	}
</style>
