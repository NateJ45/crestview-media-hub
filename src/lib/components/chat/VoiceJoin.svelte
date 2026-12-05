<script module lang="ts">
	/** The permission line is said once a visit. */
	let told = false;
</script>

<script lang="ts">
	// "Join voice" in a room (docs/REFERENCE.md "Team chat", "Voice"; DESIGN.md "Chat"): only in rooms with a call
	// (`page.data.voice.rooms`: team rooms, Leaders, open Sunday crews) while voice is on. The first
	// join of a visit says what is about to happen before the browser asks for the microphone. While
	// voice rests for the month the button is replaced by that calm line.
	// `header`: a small button in the room header. `composer`: the last button in a phone's composer
	// pill, a 44px waveform: Join voice, then Hold to talk in a push-to-talk call or Mute in an open one.
	import { page } from '$app/state';
	import Button from '../ui/Button.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Icon from '../Icon.svelte';
	import VoiceTalk from './VoiceTalk.svelte';
	import { voice } from '#lib/voice-client.svelte.js';
	import { pushToTalkByDefault } from '#lib/voice.js';

	let {
		room,
		label,
		variant = 'header'
	}: { room: string; label: string; variant?: 'header' | 'composer' } = $props();

	type VoiceData = { rooms: string[]; resting: string | null } | null | undefined;
	const data = $derived(page.data.voice as VoiceData);
	const here = $derived(!!data?.rooms.includes(room));
	const inThis = $derived(voice.room === room);
	const busy = $derived(voice.status === 'asking' || voice.status === 'connecting');
	const resting = $derived(voice.resting ?? data?.resting ?? null);
	let askOpen = $state(false);

	function start() {
		if (voice.room || told) void voice.join(room, label);
		else askOpen = true;
	}
	function go() {
		told = true;
		askOpen = false;
		void voice.join(room, label);
	}
</script>

{#if here}
	{#if variant === 'composer'}
		<span class="cmp">
			{#if inThis && voice.ptt}
				<VoiceTalk iconOnly />
			{:else if inThis}
				<button
					type="button"
					class="wave"
					aria-pressed={voice.muted}
					aria-label={voice.muted ? 'Muted, unmute' : 'Mute'}
					onclick={() => voice.toggleMute()}
				>
					<Icon name={voice.muted ? 'mic-off' : 'waveform'} size={20} stroke={2.2} />
				</button>
			{:else if !resting}
				<button type="button" class="wave" aria-label="Join voice" disabled={busy} onclick={start}>
					<Icon name="waveform" size={20} stroke={2.2} />
				</button>
			{/if}
		</span>
	{:else if inThis}
		<span class="hdr">
			{#if !voice.stageOpen}
				<Button
					variant="secondary"
					size="sm"
					icon="waveform"
					onclick={() => (voice.stageOpen = true)}
				>
					Show the call
				</Button>
			{/if}
			<Button variant="secondary" size="sm" icon="phone-off" onclick={() => voice.leave()}>
				Leave voice
			</Button>
		</span>
	{:else if resting}
		<span class="rest">{resting}</span>
	{:else}
		<span class="hdr">
			<Button variant="secondary" size="sm" icon="mic" {busy} onclick={start}>Join voice</Button>
		</span>
	{/if}

	<Sheet bind:open={askOpen} title="Join voice in {label}?">
		<div class="ask">
			<p>
				Your browser will ask to use your microphone. Voice is sound only: no camera, no screen
				sharing, and nothing is recorded.
			</p>
			<p>
				{pushToTalkByDefault(room)
					? 'In a crew room you hold Talk to speak, so the booth stays quiet.'
					: 'Your mic is on when you join. Mute is in the voice bar.'}
				Leaving Chat leaves the call.
			</p>
		</div>
		{#snippet footer()}
			<Button variant="secondary" onclick={() => (askOpen = false)}>Not now</Button>
			<Button variant="primary" icon="mic" onclick={go}>Join voice</Button>
		{/snippet}
	</Sheet>
{/if}

<style>
	.wave {
		display: inline-grid;
		place-items: center;
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--ink2);
		cursor: pointer;
	}
	.wave:hover,
	.wave[aria-pressed='true'] {
		background: var(--sf2);
		color: var(--ink);
	}
	.wave:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	.wave:disabled {
		opacity: 0.5; /* raw-ok: not ready while connecting */
		cursor: default;
	}
	/* The composer's voice button is for phones; from 1024px the room header and the rail have it. */
	.cmp {
		display: contents;
	}
	@media (min-width: 1024px) {
		.cmp {
			display: none;
		}
	}
	/* Below 1024px the composer's waveform and the bar over it join and leave instead. */
	.hdr {
		display: none;
	}
	@media (min-width: 1024px) {
		.hdr {
			display: contents;
		}
	}
	.rest {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.ask {
		display: grid;
		gap: var(--s-3);
	}
	.ask p {
		margin: 0;
	}
</style>
