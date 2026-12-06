<script lang="ts">
	// Sign in: the one large email field on the stage (round 2, after Details Grail): the words
	// on an underline, the way the public pages write big. Bound, so a re-render after a submit
	// keeps what was typed. A problem shows under it and is tied to the field.
	import { rise } from '#lib/motion.js';

	// The same big field also asks for the guardian's email and the child's first name ("My guardian
	// gets my emails"), so the words, id, name and kind of input are props.
	let {
		value = $bindable(''),
		problem = null,
		id = 'email',
		name = 'email',
		label = 'Your email address',
		hint = 'Use the email the rota emails go to.',
		type = 'email',
		placeholder = 'you@example.com',
		autocomplete = 'email'
	}: {
		value?: string;
		problem?: string | null;
		id?: string;
		name?: string;
		label?: string;
		hint?: string;
		type?: 'email' | 'text';
		placeholder?: string;
		autocomplete?: 'email' | 'given-name' | 'off';
	} = $props();
</script>

<div class="big-field">
	<label for={id}>{label}</label>
	<input
		{id}
		{name}
		{type}
		inputmode={type === 'email' ? 'email' : 'text'}
		{autocomplete}
		{placeholder}
		autocapitalize={type === 'email' ? 'off' : 'words'}
		spellcheck="false"
		required
		aria-invalid={problem ? 'true' : undefined}
		aria-describedby={problem ? `${id}-hint ${id}-err` : `${id}-hint`}
		bind:value
	/>
	<p class="hint" id="{id}-hint">{hint}</p>
	{#if problem}
		<p class="si-note" id="{id}-err" role="alert" transition:rise>{problem}</p>
	{/if}
</div>

<style>
	/* One large email field: words on an underline, the way the public pages write big. */
	.big-field {
		display: grid;
		gap: var(--s-2);
	}
	.big-field label {
		font-weight: var(--w-semi);
		color: var(--pub-on-stage);
	}
	/* A real field (2026-12-05 polish pass): a filled, ringed box one step taller than a button,
	   its words at --t-lg, so a long address is read whole. The old display-size underline
	   clipped any real email after about fifteen letters. */
	.big-field input {
		width: 100%;
		min-height: max(3.5rem, var(--input-h));
		padding: var(--s-3) var(--s-4);
		border: 0;
		border-radius: var(--r-sm);
		background: color-mix(in srgb, var(--pub-on-stage) 8%, transparent);
		box-shadow: inset 0 0 0 var(--ring-w-1) color-mix(in srgb, var(--pub-on-stage) 45%, transparent);
		color: var(--pub-on-stage);
		font: inherit;
		font-size: var(--t-lg);
		font-weight: var(--w-medium);
		caret-color: var(--pub-accent);
		transition:
			background-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	.big-field input::placeholder {
		color: color-mix(in srgb, var(--pub-on-stage) 50%, transparent);
		font-weight: var(--w-regular);
	}
	@media (hover: hover) {
		.big-field input:hover {
			box-shadow: inset 0 0 0 var(--ring-w-1)
				color-mix(in srgb, var(--pub-on-stage) 75%, transparent);
		}
	}
	.big-field input:focus-visible {
		outline: none;
		background: color-mix(in srgb, var(--pub-on-stage) 12%, transparent);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--pub-on-stage);
	}
	.big-field input[aria-invalid='true'] {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--badbg);
	}
	/* A browser's saved address keeps the stage's colours instead of a pale autofill box. */
	.big-field input:-webkit-autofill {
		-webkit-text-fill-color: var(--pub-on-stage);
		caret-color: var(--pub-on-stage);
		transition: background-color 9999s; /* raw-ok: holds the browser's autofill paint off for good; not a motion duration */
	}
	.hint {
		font-size: var(--t-sm);
		color: var(--pub-quiet-on-stage);
	}
	@media (prefers-reduced-motion: reduce) {
		.big-field input {
			transition: none;
		}
	}
</style>
