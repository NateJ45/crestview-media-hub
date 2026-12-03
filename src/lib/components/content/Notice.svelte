<script lang="ts">
	// A short message after an action: what happened, in words. `bad` for a problem (read out
	// at once); otherwise a calm confirmation. Colour sits beside words, never alone.
	import type { Snippet } from 'svelte';
	import { rise } from '#lib/motion.js';

	let { bad = false, children }: { bad?: boolean; children: Snippet } = $props();
</script>

<p class="notice" class:bad in:rise={{ duration: 160, y: 4 }} role={bad ? 'alert' : 'status'}>
	{@render children()}
</p>

<style>
	.notice {
		margin: 0;
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-sm);
		border-left: 4px solid var(--ok);
		background: var(--okbg);
		color: var(--ink);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		animation: notice-in var(--dur-2, 180ms) var(--ease-out, ease-out);
	}
	.bad {
		border-color: var(--bad);
		background: var(--badbg);
	}
	@keyframes notice-in {
		from {
			opacity: 0;
		}
	}
</style>
