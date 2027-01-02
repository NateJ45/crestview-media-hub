<script lang="ts">
	// One line of text changed where it is read (DESIGN.md "Quick controls"): the value is a button
	// with a pencil; pressing it puts a box in its place with Save and Cancel. Enter saves, Escape
	// puts it back (and never closes the sheet around it). Unlike a pick, typing needs its own Save,
	// so a half-typed address is never kept. `onsave` answers true once it is saved; the box stays
	// open, with what was typed, when it is not. Focus goes back to the value afterwards.
	import { onMount, tick, untrack } from 'svelte';
	import Icon from '../Icon.svelte';
	import Button from './Button.svelte';

	let {
		value,
		label,
		shown,
		empty = 'Add',
		heading,
		type = 'text',
		check,
		clearable = false,
		maxlength,
		ready = false,
		oncancel,
		onsave
	}: {
		value: string;
		/** What it is and whose: "Sam's email". The box's spoken name. */
		label: string;
		/** The value in words, when it is not read as it is kept (a date). */
		shown?: string;
		/** The button's words when there is no value yet. */
		empty?: string;
		/** Said over the open box where nothing beside it says what to type. */
		heading?: string;
		type?: 'text' | 'email' | 'date';
		/** What is wrong with what was typed, in plain words; null when it can be saved. */
		check?: (v: string) => string | null;
		/** May be saved empty. */
		clearable?: boolean;
		maxlength?: number;
		/** Starts with its box open and ready to type in, where a button elsewhere led here to do just that. */
		ready?: boolean;
		/** Closed again with nothing saved. */
		oncancel?: () => void;
		onsave: (value: string) => Promise<boolean>;
	} = $props();

	let open = $state(untrack(() => ready));
	let typed = $state('');
	let busy = $state(false);
	let wrong = $state('');
	let box = $state<HTMLInputElement>();
	let face = $state<HTMLButtonElement>();
	const id = $props.id();

	async function start() {
		typed = value;
		wrong = '';
		open = true;
		await tick();
		box?.focus();
		if (type !== 'date') box?.select();
	}
	onMount(() => {
		if (ready) box?.focus();
	});
	async function stop(saved = false) {
		open = false;
		if (!saved) oncancel?.();
		await tick();
		face?.focus();
	}
	async function save() {
		if (busy) return;
		const v = typed.trim();
		if (v === value.trim()) return stop();
		wrong = (!v && !clearable ? 'Type something first.' : check?.(v)) ?? '';
		if (wrong) return box?.focus();
		busy = true;
		const saved = await onsave(v);
		busy = false;
		if (saved) await stop(true);
		else box?.focus();
	}
	function keys(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			e.preventDefault();
			void save();
		} else if (e.key === 'Escape') {
			// The sheet this sits in also closes on Escape: this one is only for the box.
			e.preventDefault();
			e.stopPropagation();
			if (!busy) void stop();
		}
	}
</script>

{#if open}
	<div class="edit">
		{#if heading}<label class="heading" for="{id}-box">{heading}</label>{/if}
		<input
			class="input"
			id="{id}-box"
			bind:this={box}
			bind:value={typed}
			{type}
			autocomplete="off"
			{maxlength}
			aria-label={heading ? undefined : label}
			aria-invalid={wrong ? 'true' : undefined}
			aria-describedby={wrong ? `${id}-w` : undefined}
			readonly={busy}
			onkeydown={keys}
		/>
		{#if wrong}<p class="wrong" id="{id}-w" role="alert">{wrong}</p>{/if}
		<div class="acts">
			<Button type="button" size="sm" {busy} busyLabel="Saving" onclick={save}>Save</Button>
			<Button type="button" size="sm" variant="quiet" disabled={busy} onclick={() => stop()}>
				Cancel
			</Button>
		</div>
	</div>
{:else}
	<button
		type="button"
		class="face"
		class:none={!value}
		bind:this={face}
		aria-label={value ? `Change ${label}: ${shown ?? value}` : `${empty}: ${label}`}
		onclick={start}
	>
		<span>{value ? (shown ?? value) : empty}</span>
		<Icon name={value ? 'edit' : 'plus'} size={16} />
	</button>
{/if}

<style>
	.edit {
		display: grid;
		gap: var(--s-2);
		width: 100%;
		max-width: 28rem;
	}
	.heading {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.wrong {
		margin: 0;
		color: var(--bad);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
	}
	.acts {
		display: flex;
		gap: var(--s-2);
	}
	.face {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		max-width: 100%;
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--field);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		text-align: start;
		cursor: pointer;
		transition: border-color var(--dur-1) var(--press);
	}
	.face span {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.face :global(svg) {
		flex: none;
		color: var(--ink3);
	}
	.face.none {
		color: var(--ink2);
	}
	@media (hover: hover) {
		.face:hover {
			border-color: var(--ctl);
		}
	}
</style>
