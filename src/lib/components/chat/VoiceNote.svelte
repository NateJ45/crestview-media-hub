<script lang="ts">
	// A voice message (build A2, DESIGN.md "Voice messages"): one round play button, a progress bar
	// you can also seek with the arrow keys, and its length. "Show the words" asks for a Whisper
	// transcript once (the hub keeps it with the message for everyone), always marked "may be
	// wrong"; DMs never have one. The audio is played from the hub only; nothing autoplays.
	import { durationWords, type ChatFileView } from '#lib/chat-attach.js';
	import Icon from '../Icon.svelte';

	let {
		file,
		ontranscript
	}: {
		file: ChatFileView;
		ontranscript?: (
			id: string
		) => Promise<{ ok: true; text: string } | { ok: false; message: string }>;
	} = $props();

	let audio = $state<HTMLAudioElement>();
	let playing = $state(false);
	let at = $state(0);
	let length = $state(0);
	let words = $state<string | null>(null);
	let note = $state('');
	let busy = $state(false);
	let showWords = $state(false);

	const total = $derived(length || file.durationMs / 1000);
	const share = $derived(total > 0 ? Math.min(100, (at / total) * 100) : 0);
	const text = $derived(words ?? file.transcript ?? null);

	function toggle() {
		if (!audio) return;
		if (audio.paused) void audio.play().catch(() => (note = 'That did not play. Try again.'));
		else audio.pause();
	}
	function seek(e: KeyboardEvent) {
		if (!audio || !total) return;
		const step = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0;
		if (!step) return;
		e.preventDefault();
		audio.currentTime = Math.max(0, Math.min(total, audio.currentTime + step));
	}
	function seekTo(e: MouseEvent) {
		if (!audio || !total) return;
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		audio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total;
	}
	async function ask() {
		if (text !== null) {
			showWords = !showWords;
			return;
		}
		if (!ontranscript) return;
		busy = true;
		note = '';
		const r = await ontranscript(file.id);
		busy = false;
		if (r.ok) {
			words = r.text;
			showWords = true;
		} else note = r.message;
	}
</script>

<div class="voice">
	<div class="bar">
		<button
			type="button"
			class="play"
			aria-label={playing ? 'Pause the voice message' : 'Play the voice message'}
			onclick={toggle}
		>
			<Icon name={playing ? 'pause' : 'play'} size={18} stroke={2.4} />
		</button>
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<div
			class="track"
			role="slider"
			tabindex="0"
			aria-label="Position in the voice message"
			aria-valuemin={0}
			aria-valuemax={Math.round(total)}
			aria-valuenow={Math.round(at)}
			aria-valuetext="{durationWords(at * 1000)} of {durationWords(total * 1000)}"
			onkeydown={seek}
			onclick={seekTo}
		>
			<span class="fill" style:width="{share}%"></span>
		</div>
		<span class="time">{durationWords((playing || at ? at : total) * 1000)}</span>
	</div>
	<audio
		bind:this={audio}
		src={file.url}
		preload="none"
		onplay={() => (playing = true)}
		onpause={() => (playing = false)}
		onended={() => {
			playing = false;
			at = 0;
		}}
		ontimeupdate={() => (at = audio?.currentTime ?? 0)}
		onloadedmetadata={() => {
			const d = audio?.duration ?? 0;
			if (Number.isFinite(d) && d > 0) length = d;
		}}
	></audio>
	{#if text !== null || file.mayTranscribe}
		<button type="button" class="words-btn" aria-expanded={showWords} disabled={busy} onclick={ask}>
			{busy ? 'Listening…' : showWords ? 'Hide the words' : 'Show the words'}
		</button>
	{/if}
	{#if showWords && text !== null}
		<p class="words">
			{text || 'No words were heard.'}
			<span class="may">Written by a computer and may be wrong.</span>
		</p>
	{/if}
	{#if note}<p class="note" role="status">{note}</p>{/if}
</div>

<style>
	.voice {
		display: grid;
		gap: var(--s-1);
		width: min(100%, calc(var(--s-16) * 5));
		margin-block: var(--s-1);
		padding: var(--s-2);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--ring);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.play {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--input-h);
		height: var(--input-h);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--btn);
		color: var(--btnink);
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-out);
	}
	.play:active {
		transform: scale(0.94); /* raw-ok: a press nudge, as every kit button */
	}
	.track {
		position: relative;
		flex: 1;
		height: var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring);
		cursor: pointer;
	}
	.fill {
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0;
		border-radius: inherit;
		background: var(--acc);
		transition: width var(--dur-1) linear;
	}
	.time {
		flex: none;
		min-width: 3ch;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.words-btn {
		justify-self: start;
		min-height: var(--input-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.words-btn:hover:not(:disabled) {
		background: var(--sf2);
	}
	.words {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		font-size: var(--chat-text, var(--t-base));
	}
	.may,
	.note {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.play:focus-visible,
	.track:focus-visible,
	.words-btn:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the control */
	}
	@media (prefers-reduced-motion: reduce) {
		.play,
		.fill {
			transition: none;
		}
	}
</style>
