<script lang="ts">
	// A short status in words with a small icon: "Confirmed", "Not yet", "Sam can't make it".
	// Quieter than a Badge, for inside table cells and lists. The words always carry the
	// meaning; the colour and icon are extra.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import { changed } from '#lib/motion.js';

	let { tone = 'ok', children }: { tone?: 'ok' | 'neutral' | 'bad'; children: Snippet } = $props();

	const icon = $derived(tone === 'ok' ? 'check' : tone === 'neutral' ? 'clock' : 'close');
</script>

<span class="mark {tone}" use:changed>
	<Icon name={icon} size={18} stroke={2.4} />
	<span>{@render children()}</span>
</span>

<style>
	.mark {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-width: 0;
		vertical-align: middle;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		transition: color var(--dur-swap) var(--press);
	}
	.mark span {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.mark :global(svg) {
		flex: none;
	}
	.ok {
		color: var(--ok);
	}
	.neutral {
		color: var(--ink2);
	}
	.bad {
		color: var(--badink);
	}
</style>
