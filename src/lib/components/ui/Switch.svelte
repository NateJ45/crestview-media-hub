<script lang="ts">
	// An on/off switch that is a real submit button, so it posts its form without script
	// (`name` = the value it would switch TO). The word beside the track says the state, so it
	// never rests on colour alone. DESIGN.md "Switch".
	let {
		checked,
		label,
		name = 'on',
		onValue = 'yes',
		offValue = 'no',
		disabled = false
	}: {
		checked: boolean;
		/** What it switches, for a screen reader ("Celebrations"). */
		label: string;
		name?: string;
		onValue?: string;
		offValue?: string;
		disabled?: boolean;
	} = $props();
</script>

<button
	type="submit"
	class="sw"
	role="switch"
	aria-checked={checked}
	aria-label={label}
	{name}
	value={checked ? offValue : onValue}
	{disabled}
>
	<span class="track" aria-hidden="true"><span class="knob"></span></span>
	<span class="word" aria-hidden="true">{checked ? 'On' : 'Off'}</span>
</button>

<style>
	.sw {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.sw:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.sw:disabled {
		cursor: progress;
	}
	.track {
		display: flex;
		align-items: center;
		width: calc(var(--s-6) * 2);
		height: var(--s-6);
		padding: var(--s-h);
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring-2);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.knob {
		width: calc(var(--s-6) - var(--s-1));
		height: calc(var(--s-6) - var(--s-1));
		border-radius: 50%;
		background: var(--ink2);
		transition: transform var(--dur-2) var(--ease-out);
	}
	[aria-checked='true'] .track {
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	[aria-checked='true'] .knob {
		transform: translateX(var(--s-6));
		background: var(--acc);
	}
	@media (prefers-reduced-motion: reduce) {
		.track,
		.knob {
			transition: none;
		}
	}
</style>
