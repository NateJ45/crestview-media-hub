<script lang="ts">
	// One big tappable choice for the in-app forms: a radio (pick one) or a checkbox (pick any).
	// The parent owns the state: pass `checked` and handle `onchange`. standard button height, whole pill taps.
	// `shape="tile"` is the same control as a full-width rounded row, for a `ChoiceGroup grid`:
	// the choices share one column width, so a set of answers reads as a list and never as a
	// ragged wall of pills (DESIGN.md "Volunteer forms").
	import Icon from '#lib/components/Icon.svelte';

	let {
		type,
		name,
		value,
		label,
		checked,
		onchange,
		hint,
		shape = 'pill'
	}: {
		type: 'radio' | 'checkbox';
		name: string;
		value: string;
		label: string;
		checked: boolean;
		onchange: () => void;
		hint?: string;
		shape?: 'pill' | 'tile';
	} = $props();
</script>

<label class="chk tap" class:round={type === 'radio'} class:tile={shape === 'tile'}>
	<input {type} {name} {value} {checked} {onchange} />
	<span class="box" aria-hidden="true"><Icon name="check" size={20} stroke={3} /></span>
	<span class="txt">
		<span>{label}</span>
		{#if hint}<span class="hint">{hint}</span>{/if}
	</span>
</label>

<style>
	.chk {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h);
		max-width: 100%;
		padding: var(--s-2) var(--s-4) var(--s-2) var(--s-3);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring-2);
		cursor: pointer;
		font-weight: var(--w-semi);
		transition:
			background-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	.tile {
		display: flex;
		width: 100%;
		height: 100%;
		border-radius: var(--r-sm);
		padding-inline-end: var(--s-3);
	}
	.chk input {
		position: absolute;
		opacity: 0;
		inset: 0;
		margin: 0;
		cursor: pointer;
	}
	.txt {
		display: flex;
		flex-direction: column;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.hint {
		font-weight: var(--w-regular);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.box {
		flex: none;
		width: 28px;
		height: 28px;
		border-radius: var(--r-sm);
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--ink3);
		color: transparent;
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-spring);
	}
	.round .box {
		border-radius: 50%;
	}
	.chk:has(input:checked) {
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	.chk:has(input:checked) .box {
		background: var(--acc);
		color: var(--sf);
		box-shadow: none;
	}
	.chk:has(input:focus-visible) {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	@media (hover: hover) {
		.chk:hover {
			box-shadow: inset 0 0 0 var(--ring-w-2) var(--ink3);
		}
		.chk:has(input:checked):hover {
			box-shadow: var(--ring-acc);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.box {
			transition: none;
		}
	}
</style>
