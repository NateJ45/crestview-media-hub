<script lang="ts">
	// The 6-digit sign-in code as six big boxes. Underneath it is ONE real input
	// (autocomplete="one-time-code", numeric keypad), so paste, phone autofill and screen readers
	// all see a single field. Before scripts load (or without them) the input shows as a plain
	// big field; once mounted it sits invisibly over the boxes, which draw what was typed.
	// On the sixth digit (typed, pasted or autofilled) the form sends itself, once per value: a
	// wrong code stays in the boxes and is not sent again until it changes. The form's own button
	// stays for no-script and for anyone who prefers it; the server counts both the same.
	import { onMount } from 'svelte';

	let {
		id,
		name = 'code',
		label,
		error = null,
		describedby
	}: {
		id: string;
		name?: string;
		/** The visible label sits outside; this names the field for screen readers. */
		label: string;
		error?: string | null;
		describedby?: string;
	} = $props();

	let value = $state('');
	let enhanced = $state(false);
	let focused = $state(false);
	let input: HTMLInputElement;
	onMount(() => {
		enhanced = true;
		input.focus();
	});

	const digits = $derived(Array.from({ length: 6 }, (_, i) => value[i] ?? ''));
	const current = $derived(Math.min(value.length, 5));

	function tidy(e: Event & { currentTarget: HTMLInputElement }) {
		// Keep digits only, at most six: "123 456" or "123-456" pasted from the email both work.
		value = e.currentTarget.value.replace(/\D/g, '').slice(0, 6);
		e.currentTarget.value = value;
		if (value.length === 6 && value !== sent) {
			sent = value;
			e.currentTarget.form?.requestSubmit();
		}
	}
	/** The last code this field sent by itself. */
	let sent = '';
</script>

<div class="code" class:enhanced class:focused class:bad={!!error}>
	<input
		bind:this={input}
		{id}
		{name}
		class="real"
		type="text"
		inputmode="numeric"
		autocomplete="one-time-code"
		autocapitalize="off"
		spellcheck="false"
		required
		aria-label={label}
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={describedby}
		oninput={tidy}
		onfocus={() => (focused = true)}
		onblur={() => (focused = false)}
	/>
	<div class="boxes" aria-hidden="true">
		{#each digits as d, i (i)}
			<span
				class="box"
				class:filled={d !== ''}
				class:now={focused && i === current}
				class:mid={i === 2}
			>
				{#if d}<span class="digit">{d}</span>{/if}
			</span>
		{/each}
	</div>
</div>

<style>
	.code {
		position: relative;
		width: 100%;
		max-width: 26rem;
	}
	/* Without scripts: one plain, big field. */
	.real {
		width: 100%;
		min-height: 72px;
		padding: 0 var(--s-4);
		border: 2px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		letter-spacing: 0.3em; /* raw-ok: spaced digits of a one-time code */
		font-variant-numeric: tabular-nums;
	}
	.real:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
		border-color: var(--acc);
	}
	.boxes {
		display: none;
	}
	/* With scripts: the input covers the boxes, invisible but focusable and pasteable. */
	.enhanced .real {
		position: absolute;
		inset: 0;
		z-index: 1;
		min-height: 0;
		height: 100%;
		border: 0;
		background: transparent;
		color: transparent;
		caret-color: transparent;
		outline: none;
		letter-spacing: 0;
		cursor: text;
	}
	.enhanced .real::selection {
		background: transparent;
	}
	.enhanced .boxes {
		display: grid;
		/* Three, a wider gap, three (the email reads 123 456). The gap is a column of its own, so all
		   six boxes stay the same width. */
		grid-template-columns: repeat(3, minmax(0, 1fr)) var(--s-2) repeat(3, minmax(0, 1fr));
		gap: var(--s-2);
	}
	.box {
		display: grid;
		place-items: center;
		height: 72px;
		border: 2px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
		transition:
			border-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	.box.mid + .box {
		grid-column-start: 5;
	}
	.box.filled {
		border-color: var(--ink3);
	}
	.box.now {
		border-color: var(--acc);
		box-shadow: 0 0 0 var(--ring-w-3) var(--accbg);
	}
	.bad .box {
		border-color: var(--bad);
	}
	.digit {
		animation: pop var(--dur-2) var(--ease-spring) both;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(4px) scale(0.85);
		}
	}
	/* prettier-ignore */
	@media (max-width: 360px) { /* raw-ok: small-phone fix for 320 to 360px (400 for the clock row); the set starts at 480 */
		.box {
			height: 60px;
			font-size: var(--t-lg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.digit {
			animation: none;
		}
	}
</style>
