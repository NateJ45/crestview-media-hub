<script lang="ts">
	// How an item is doing: a square-cornered lamp with a shape and the word, never red or
	// green (those are Live and Next). Working is the quiet blue tick, Watch it the amber
	// triangle, Out of action the solid ink cross. The colours fade when the state changes.
	import { GEAR_STATE_WORDS, type GearState } from '#lib/gear.js';

	let {
		state,
		size = 'md',
		quiet = false
	}: {
		state: GearState;
		/** `lg`: the lead of an item's page. */
		size?: 'md' | 'lg';
		/** In a long list: Working is plain words with its tick, so only the items that need
		 * someone wear a lamp. Watch it and Out of action are unchanged. */
		quiet?: boolean;
	} = $props();
</script>

<span class="lamp {state}" class:lg={size === 'lg'} class:quiet>
	<svg
		width={size === 'lg' ? 18 : 14}
		height={size === 'lg' ? 18 : 14}
		viewBox="0 0 16 16"
		aria-hidden="true"
	>
		{#if state === 'working'}
			<path d="M2.5 8.500l3.5 3.500 7.500-8" />
		{:else if state === 'watch'}
			<path d="M8 1.800L15 14H1zM8 6.200v3.600M8 12v.1" />
		{:else}
			<path d="M3.500 3.500l9 9M12.500 3.500l-9 9" />
		{/if}
	</svg>
	{GEAR_STATE_WORDS[state]}
</span>

<style>
	.lamp {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 1.75rem;
		padding: var(--s-h) var(--s-2h);
		border-radius: var(--r-xs);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		white-space: nowrap;
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	svg {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.lg {
		min-height: var(--btn-h);
		padding: var(--s-1) var(--s-4);
		border-radius: var(--r-sm);
		font-size: var(--t-md);
	}
	.working {
		background: var(--accbg);
		color: var(--acc);
		box-shadow: inset 0 0 0 var(--ring-w-1) color-mix(in srgb, var(--acc) 30%, transparent);
	}
	.working.quiet {
		padding-inline: 0;
		background: none;
		box-shadow: none;
		color: var(--ink2);
		font-weight: var(--w-medium);
	}
	.working.quiet svg {
		color: var(--acc);
	}
	.watch {
		background: var(--warnbg);
		color: var(--warn);
		box-shadow: var(--ring-warn);
	}
	.out {
		background: var(--ink);
		color: var(--sf);
	}
</style>
