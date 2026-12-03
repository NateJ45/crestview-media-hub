<script lang="ts">
	// "Speak a search" (docs/SEARCH.md "Speak a search"): a mic button for a search box. Shown
	// only when the admin switch is on AND the browser can turn speech into words (Web Speech
	// API). The browser's own speech service does the listening (Chrome sends the sound to
	// Google); the hub never records or stores the sound or the words: they only fill the box.
	// Listening says so with a word and an icon; Esc or a second press stops; reduced motion
	// gets no pulse.
	import { onDestroy } from 'svelte';
	import Icon from '../Icon.svelte';
	import { heardText, voiceProblem } from '#lib/search/voice.js';
	import { sem } from '#lib/semantics.js';

	let {
		on,
		onwords,
		listening = $bindable(false),
		problem = $bindable(''),
		label = 'Speak a search'
	}: {
		/** The admin switch (Switches, Search). */
		on: boolean;
		/** What was heard so far; `done` once the browser has finished. */
		onwords: (text: string, done: boolean) => void;
		listening?: boolean;
		/** What went wrong, in words, for the host to show under its box ('' when fine). */
		problem?: string;
		label?: string;
	} = $props();

	type Recognition = {
		lang: string;
		interimResults: boolean;
		continuous: boolean;
		maxAlternatives: number;
		start(): void;
		stop(): void;
		abort(): void;
		onresult:
			| ((e: {
					results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
			  }) => void)
			| null;
		onerror: ((e: { error: string }) => void) | null;
		onend: (() => void) | null;
	};
	type RecognitionCtor = new () => Recognition;

	let supported = $state(false);
	let rec: Recognition | null = null;

	$effect(() => {
		const w = window as unknown as {
			SpeechRecognition?: RecognitionCtor;
			webkitSpeechRecognition?: RecognitionCtor;
		};
		supported = !!(w.SpeechRecognition || w.webkitSpeechRecognition);
	});

	function ctor(): RecognitionCtor | null {
		const w = window as unknown as {
			SpeechRecognition?: RecognitionCtor;
			webkitSpeechRecognition?: RecognitionCtor;
		};
		return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
	}

	export function stop() {
		if (!rec) return;
		rec.stop();
	}

	function start() {
		const C = ctor();
		if (!C) return;
		problem = '';
		const r = new C();
		r.lang = 'en-US';
		r.interimResults = true;
		r.continuous = false;
		r.maxAlternatives = 1;
		let finalText = '';
		r.onresult = (e) => {
			const parts: string[] = [];
			let done = true;
			for (let i = 0; i < e.results.length; i++) {
				parts.push(e.results[i][0].transcript);
				if (!e.results[i].isFinal) done = false;
			}
			finalText = heardText(parts);
			onwords(finalText, done);
		};
		r.onerror = (e) => {
			problem = voiceProblem(e.error);
		};
		r.onend = () => {
			listening = false;
			rec = null;
			if (finalText) {
				onwords(finalText, true);
				problem = '';
			}
		};
		rec = r;
		try {
			r.start();
			listening = true;
		} catch {
			rec = null;
			listening = false;
			problem = voiceProblem('');
		}
	}

	function toggle() {
		if (listening) stop();
		else start();
	}

	function onkey(e: KeyboardEvent) {
		// Esc stops listening and keeps the dialog open; with nothing to stop, Esc does its usual.
		if (e.key === 'Escape' && listening) {
			e.preventDefault();
			e.stopPropagation();
			stop();
		}
	}

	onDestroy(() => rec?.abort());
</script>

{#if on && supported}
	<button
		type="button"
		class="voice"
		class:listening
		aria-pressed={listening}
		aria-label={listening ? 'Stop listening' : label}
		title={listening ? 'Stop listening (Esc)' : label}
		onclick={toggle}
		onkeydown={onkey}
	>
		<span class="ic" aria-hidden="true">
			<Icon name={sem('search-voice').icon} size={20} stroke={2.2} />
		</span>
		{#if listening}<span class="word" aria-hidden="true">Listening</span>{/if}
	</button>
	<span class="visually-hidden" role="status" aria-live="polite">
		{listening ? 'Listening. Say what you are looking for.' : problem}
	</span>
{/if}

<style>
	.voice {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-width: var(--btn-h);
		min-height: var(--btn-h);
		padding: 0 var(--s-2);
		border: 1px solid transparent;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease-out),
			color var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	.voice:hover {
		background: var(--sf2);
		color: var(--ink);
	}
	.voice:active {
		transform: scale(0.96);
	}
	.voice:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.voice.listening {
		padding: 0 var(--s-3);
		border-color: var(--acc);
		background: var(--accbg);
		color: var(--acc);
	}
	.ic {
		display: inline-flex;
		position: relative;
	}
	/* Only a live thing pulses: the mic while it listens. */
	.voice.listening .ic::after {
		content: '';
		position: absolute;
		inset: calc(var(--s-1h) * -1);
		border-radius: 50%;
		border: 2px solid currentColor;
		opacity: 0;
		animation: voice-ring 1.4s var(--ease-out) infinite;
	}
	@keyframes voice-ring {
		from {
			opacity: 0.6;
			transform: scale(0.7);
		}
		to {
			opacity: 0;
			transform: scale(1.3);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.voice,
		.voice.listening .ic::after {
			transition: none;
			animation: none;
		}
	}
	:global(html.calm) .voice.listening .ic::after {
		animation: none;
	}
	@media (pointer: coarse) {
		.voice {
			min-width: 44px;
			min-height: 44px;
		}
	}
</style>
