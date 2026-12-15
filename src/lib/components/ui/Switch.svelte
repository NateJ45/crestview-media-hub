<script lang="ts">
	// An on/off switch that is a real submit button, so it posts its form without script
	// (`name` = the value it would switch TO). The word beside the track says the state, so it
	// never rests on colour alone. DESIGN.md "Switch".
	// `box`: the same look as a checkbox inside a larger form (a grid of choices, or a form with
	// its own Save): it posts `name` only when on, and `onchange` lets the form send itself.
	let {
		checked = $bindable(),
		label,
		name = 'on',
		onValue = 'yes',
		offValue = 'no',
		disabled = false,
		box = false,
		word = true,
		onchange
	}: {
		checked: boolean;
		/** What it switches, for a screen reader ("Celebrations"). */
		label: string;
		name?: string;
		onValue?: string;
		offValue?: string;
		disabled?: boolean;
		/** A checkbox, not a submit button. */
		box?: boolean;
		/** Draw "On" / "Off" beside the track (leave it out only where a column heading and the
		 * knob's place already say it). */
		word?: boolean;
		onchange?: (on: boolean) => void;
	} = $props();
</script>

{#if box}
	<label class="sw" class:off={disabled}>
		<input
			type="checkbox"
			class="visually-hidden"
			role="switch"
			aria-label={label}
			{name}
			{disabled}
			bind:checked
			onchange={() => onchange?.(!!checked)}
		/>
		<span class="track" aria-hidden="true"><span class="knob"></span></span>
		{#if word}<span class="word" aria-hidden="true">{checked ? 'On' : 'Off'}</span>{/if}
	</label>
{:else}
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
{/if}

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
		font-weight: var(--w-medium);
		cursor: pointer;
	}
	.sw:focus-visible {
		outline: none;
	}
	.sw:focus-visible .track,
	input:focus-visible + .track {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.sw:disabled {
		cursor: progress;
		opacity: 0.6;
	}
	/* A filled track with a white knob: grey (the control boundary colour, 3:1 on a card) when
	   off, the accent when on. The word is on the left so the knob's travel never moves it, and
	   it keeps one width whether it says On or Off. */
	.word {
		order: -1;
		min-width: 2.25ch;
		text-align: right;
	}
	[aria-checked='true'] .word,
	input:checked ~ .word {
		color: var(--ink);
	}
	.track {
		display: flex;
		align-items: center;
		width: calc(var(--s-10) + var(--s-1));
		height: var(--s-6);
		padding: var(--s-h);
		border-radius: var(--r-pill);
		background: var(--ctl);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.knob {
		width: var(--s-5);
		height: var(--s-5);
		border-radius: 50%;
		background: var(--white);
		box-shadow: var(--ctl-drop);
		transition: transform var(--dur-move) var(--ease-spring);
	}
	@media (hover: hover) {
		.sw:not(:disabled):hover .track {
			background: color-mix(in srgb, var(--ctl) 82%, var(--ink));
		}
		.sw[aria-checked='true']:not(:disabled):hover .track,
		.sw:not(:disabled):hover input:checked + .track {
			background: color-mix(in srgb, var(--btn) 88%, var(--ink));
		}
	}
	[aria-checked='true'] .track,
	input:checked + .track {
		background: var(--btn);
	}
	label.sw {
		justify-content: center;
	}
	label.off {
		cursor: not-allowed;
		opacity: 0.6;
	}
	[aria-checked='true'] .knob,
	input:checked + .track .knob {
		transform: translateX(var(--s-5));
	}
	/* The global press shrink is for buttons; a switch moves its knob instead. */
	.sw:active {
		transform: none;
	}
	.sw:not(:disabled):active .knob {
		width: var(--s-6);
	}
	.sw[aria-checked='true']:not(:disabled):active .knob {
		transform: translateX(var(--s-4));
	}
	@media (prefers-reduced-motion: reduce) {
		.track,
		.knob {
			transition: none;
		}
	}
</style>
