<script lang="ts">
	// An on/off setting that is saved WITH its form (DESIGN.md "Settings saved together"): the
	// name and one line of help on the left, the switch on the right with its word, so the
	// state never rests on colour. It is a real checkbox with `role="switch"`: it posts its
	// `name` like any checkbox, works with the keyboard, and the whole row is its label.
	// `ui/Switch` is the other kind: a submit button that saves the moment it is pressed. Never
	// mix the two on one page.
	let {
		checked = $bindable(false),
		label,
		hint = '',
		name,
		id,
		error = '',
		disabled = false,
		locked = ''
	}: {
		checked?: boolean;
		label: string;
		/** One or two plain sentences: what turning it on does. */
		hint?: string;
		name?: string;
		id: string;
		/** The server's problem with this value, shown under the row. */
		error?: string | null;
		disabled?: boolean;
		/** Why this person cannot change it ("Only an admin can change this"). Shows a lock. */
		locked?: string;
	} = $props();

	const off = $derived(disabled || !!locked);
</script>

<div class="tr" class:off>
	<label class="main" for={id}>
		<span class="label">{label}</span>
		{#if hint}<span class="hint" id="{id}-hint">{hint}</span>{/if}
		{#if locked}<span class="hint lock" id="{id}-lock">{locked}</span>{/if}
		{#if error}<span class="err" id="{id}-err">{error}</span>{/if}
	</label>
	<label class="sw" for={id}>
		<span class="word" aria-hidden="true">{checked ? 'On' : 'Off'}</span>
		<input
			type="checkbox"
			role="switch"
			{id}
			{name}
			bind:checked
			disabled={off}
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={[hint && `${id}-hint`, locked && `${id}-lock`, error && `${id}-err`]
				.filter(Boolean)
				.join(' ') || undefined}
		/>
		<span class="track" aria-hidden="true"><span class="knob"></span></span>
	</label>
</div>

<style>
	.tr {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		min-height: var(--row-list);
		padding: var(--s-3) 0;
	}
	.tr + :global(.tr) {
		border-top: 1px solid var(--ln);
	}
	.main {
		display: grid;
		gap: var(--s-h);
		flex: 1;
		min-width: 0;
		cursor: pointer;
	}
	.label {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.hint {
		max-width: 62ch;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.lock {
		color: var(--ink3);
	}
	.err {
		color: var(--bad);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
	}
	.sw {
		position: relative;
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		cursor: pointer;
	}
	.word {
		min-width: 2.25ch;
		text-align: right;
	}
	/* The checkbox covers the track, unseen: clicks, focus and the keyboard go to it. */
	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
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
	input:checked + .track {
		background: var(--btn);
	}
	input:checked + .track .knob {
		transform: translateX(var(--s-5));
	}
	.sw:has(input:checked) .word {
		color: var(--ink);
	}
	input:focus-visible + .track {
		outline: var(--ring-w-3) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.off .main,
	.off .sw,
	.off input {
		cursor: default;
	}
	.off .track {
		opacity: 0.55; /* raw-ok: a switch this person cannot change, as ui/Switch dims its own */
	}
	@media (prefers-reduced-motion: reduce) {
		.track,
		.knob {
			transition: none;
		}
	}
</style>
