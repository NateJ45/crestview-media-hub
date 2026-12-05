<script lang="ts">
	// Record a voice message in the bar's voice slot (build A2, DESIGN.md "Voice messages"), in rooms
	// without a voice call. The microphone is asked for only on this press, with one plain sentence
	// first the first time; a refusal gets a calm line, never a loop of prompts. While recording, the
	// slot shows the time, Stop and Cancel (Esc). It stops itself at the longest length. The
	// recording goes back to the bar, which sends it like a file. Nothing pulses; the timer counts.
	import { onDestroy } from 'svelte';
	import { MAX_VOICE_MS, durationWords } from '#lib/chat-attach.js';
	import Icon from '../Icon.svelte';

	let {
		onrecorded,
		onproblem
	}: {
		onrecorded: (blob: Blob, durationMs: number) => void;
		onproblem: (words: string) => void;
	} = $props();

	let recorder: MediaRecorder | null = null;
	let stream: MediaStream | null = null;
	let chunks: Blob[] = [];
	let started = 0;
	let timer: ReturnType<typeof setInterval> | undefined;
	let elapsed = $state(0);
	let recording = $state(false);
	let asking = $state(false);
	let cancelled = false;

	const supported = typeof window !== 'undefined' && 'MediaRecorder' in window;

	function pickType(): string {
		for (const t of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'])
			if (MediaRecorder.isTypeSupported(t)) return t;
		return '';
	}

	function cleanup() {
		clearInterval(timer);
		stream?.getTracks().forEach((t) => t.stop());
		stream = null;
		recorder = null;
		recording = false;
		elapsed = 0;
	}

	async function start() {
		if (!supported) {
			onproblem('This browser cannot record voice messages.');
			return;
		}
		asking = false;
		try {
			stream = await navigator.mediaDevices.getUserMedia({ audio: true });
		} catch {
			onproblem(
				'The microphone is not allowed for the hub. You can turn it on in the browser settings.'
			);
			return;
		}
		const type = pickType();
		recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
		chunks = [];
		cancelled = false;
		recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
		recorder.onstop = () => {
			const ms = Date.now() - started;
			const mime = recorder?.mimeType || type || 'audio/webm';
			const blob = new Blob(chunks, { type: mime });
			cleanup();
			if (!cancelled && blob.size && ms > 600) onrecorded(blob, Math.min(ms, MAX_VOICE_MS));
		};
		started = Date.now();
		recorder.start(1000);
		recording = true;
		timer = setInterval(() => {
			elapsed = Date.now() - started;
			if (elapsed >= MAX_VOICE_MS) stop();
		}, 250);
	}
	function stop() {
		if (recorder?.state === 'recording') recorder.stop();
	}
	function cancel() {
		cancelled = true;
		stop();
	}
	function press() {
		if (recording) stop();
		else if (!sessionStorage.getItem('cv-voice-told')) asking = true;
		else void start();
	}
	onDestroy(() => {
		cancelled = true;
		if (recorder?.state === 'recording') recorder.stop();
		cleanup();
	});
</script>

<svelte:window onkeydown={(e) => recording && e.key === 'Escape' && cancel()} />

{#if recording}
	<span class="rec" role="status">
		<span class="dot" aria-hidden="true"></span>
		<span class="t">{durationWords(elapsed)}</span>
		<button type="button" class="round" aria-label="Cancel the recording" onclick={cancel}>
			<Icon name="close" size={16} stroke={2.4} />
		</button>
		<button
			type="button"
			class="round stop"
			aria-label="Stop and keep the recording"
			onclick={stop}
		>
			<Icon name="stop" size={16} stroke={2.4} />
		</button>
	</span>
{:else}
	<button
		type="button"
		class="round"
		aria-label="Record a voice message"
		aria-expanded={asking}
		onclick={press}
	>
		<Icon name="mic" size={20} />
	</button>
{/if}
{#if asking}
	<div class="ask" role="dialog" aria-label="Record a voice message">
		<p>Your browser will ask to use the microphone. The recording goes to this room only.</p>
		<div class="row">
			<button type="button" class="link" onclick={() => (asking = false)}>Not now</button>
			<button
				type="button"
				class="go"
				onclick={() => {
					sessionStorage.setItem('cv-voice-told', '1');
					void start();
				}}
			>
				Start recording
			</button>
		</div>
	</div>
{/if}

<style>
	.round {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--input-h);
		height: var(--input-h);
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--ink2);
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	.round:hover {
		background: var(--sf);
		color: var(--ink);
	}
	.rec {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding-inline-start: var(--s-2);
	}
	.dot {
		width: var(--s-2);
		height: var(--s-2);
		border-radius: var(--r-pill);
		background: var(--acc);
	}
	.t {
		min-width: 4ch;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.stop {
		background: var(--btn);
		color: var(--btnink);
	}
	.stop:hover {
		background: var(--btn);
		color: var(--btnink);
	}
	.ask {
		position: absolute;
		inset-inline: var(--s-2);
		inset-block-end: calc(100% + var(--s-2));
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring), var(--e-3);
		z-index: var(--z-popover);
	}
	.ask p {
		margin: 0;
		font-size: var(--t-sm);
	}
	.row {
		display: flex;
		justify-content: flex-end;
		gap: var(--s-2);
	}
	.link,
	.go {
		min-height: var(--input-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-btn);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.link {
		background: transparent;
		color: var(--acc);
	}
	.go {
		background: var(--btn);
		color: var(--btnink);
	}
	.round:focus-visible,
	.link:focus-visible,
	.go:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the control */
	}
	@media (prefers-reduced-motion: reduce) {
		.round {
			transition: none;
		}
	}
</style>
