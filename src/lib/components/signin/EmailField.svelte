<script lang="ts">
	// Sign in: the one large email field on the stage (round 2, after Details Grail): the words
	// on an underline, the way the public pages write big. Bound, so a re-render after a submit
	// keeps what was typed. A problem shows under it and is tied to the field.
	import { rise } from '#lib/motion.js';

	let { value = $bindable(''), problem = null }: { value?: string; problem?: string | null } =
		$props();
</script>

<div class="big-field">
	<label for="email">Your email address</label>
	<input
		id="email"
		name="email"
		type="email"
		inputmode="email"
		autocomplete="email"
		placeholder="you@example.com"
		autocapitalize="off"
		spellcheck="false"
		required
		aria-invalid={problem ? 'true' : undefined}
		aria-describedby={problem ? 'email-hint email-err' : 'email-hint'}
		bind:value
	/>
	<p class="hint" id="email-hint">Use the email the rota emails go to.</p>
	{#if problem}
		<p class="si-note" id="email-err" role="alert" transition:rise>{problem}</p>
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
	.big-field input {
		width: 100%;
		min-height: 4rem;
		padding: var(--s-2) 0;
		border: 0;
		border-bottom: 2px solid color-mix(in srgb, var(--pub-on-stage) 55%, transparent);
		border-radius: 0;
		background: transparent;
		color: var(--pub-on-stage);
		font: inherit;
		font-size: var(--pub-statement);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-tight);
		caret-color: var(--pub-accent);
		transition:
			border-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	.big-field input::placeholder {
		color: color-mix(in srgb, var(--pub-on-stage) 45%, transparent);
	}
	@media (hover: hover) {
		.big-field input:hover {
			border-bottom-color: color-mix(in srgb, var(--pub-on-stage) 85%, transparent);
		}
	}
	.big-field input:focus-visible {
		outline: none;
		border-bottom-color: var(--pub-on-stage);
		box-shadow: 0 2px 0 0 var(--pub-on-stage); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
	}
	.big-field input[aria-invalid='true'] {
		border-bottom-color: var(--badbg);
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
