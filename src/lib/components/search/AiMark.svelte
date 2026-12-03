<script lang="ts">
	// An AI switch's state: icon, colour and word together. "Off" is calm, never red.
	import Icon from '../Icon.svelte';

	let { state }: { state: 'on' | 'waiting' | 'off' } = $props();

	const LOOK = {
		on: { icon: 'check', hue: 'ok', word: 'On' },
		waiting: { icon: 'clock', hue: 'warn', word: 'Waiting for setup' },
		off: { icon: 'clock', hue: 'neutral', word: 'Off' }
	} as const;
</script>

<span class="mark" data-hue={LOOK[state].hue}>
	<Icon name={LOOK[state].icon} size={14} stroke={2.4} />{LOOK[state].word}
</span>

<style>
	.mark {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: var(--s-h) var(--s-3);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.mark :global(svg) {
		color: var(--hue);
	}
</style>
