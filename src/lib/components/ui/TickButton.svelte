<script lang="ts">
	// The round tick at the left of a list row: one tap to say a thing is done. A hollow ring
	// until it is ticked; hover and focus preview the tick in the "ok" colour. `state="on"` is a
	// finished one (drawn, not pressable), `wait` a ring that cannot be pressed from here (someone
	// else's, or not yet taken). 44px target, reduced motion drops the fade. Always inside a form
	// that does the work; the label names what is ticked ("Mark Relabel the rack done").
	import Icon from '../Icon.svelte';

	let {
		label,
		state = 'off',
		disabled = false
	}: { label: string; state?: 'off' | 'on' | 'wait'; disabled?: boolean } = $props();
</script>

{#if state === 'off'}
	<button type="submit" class="tick" aria-label={label} {disabled}>
		<Icon name="check" size={16} />
	</button>
{:else}
	<span class="tick" class:on={state === 'on'} aria-hidden="true">
		{#if state === 'on'}<Icon name="check" size={16} />{/if}
	</span>
{/if}

<style>
	.tick {
		display: inline-grid;
		place-items: center;
		inline-size: var(--tap);
		block-size: var(--tap);
		border: 0;
		background: transparent;
		color: transparent;
		position: relative;
		border-radius: var(--r-pill);
	}
	button.tick {
		cursor: pointer;
	}
	.tick::before {
		content: '';
		position: absolute;
		inset: var(--s-3);
		border-radius: var(--r-pill);
		border: 2px solid var(--ctl);
		background: var(--field);
		transition:
			background var(--dur-2) var(--ease-out),
			border-color var(--dur-2) var(--ease-out);
	}
	.tick :global(svg) {
		position: relative;
	}
	button.tick:hover,
	button.tick:focus-visible {
		color: var(--ok);
	}
	button.tick:hover::before,
	button.tick:focus-visible::before {
		border-color: var(--ok);
		background: var(--okbg);
	}
	.tick.on {
		color: var(--field);
	}
	.tick.on::before {
		background: var(--ok);
		border-color: var(--ok);
	}
	@media (prefers-reduced-motion: reduce) {
		.tick::before {
			transition: none;
		}
	}
</style>
