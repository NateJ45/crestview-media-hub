<script lang="ts">
	// The docked voice bar while connected (docs/REFERENCE.md "Team chat", "Voice"; DESIGN.md "Chat"): at the foot
	// of the rail above the person's panel, and `compact` as one row over a phone's chat screen. It
	// holds the room's name, a connection word, Mute, Deafen, voice settings and Leave, plus Hold to
	// talk in a push-to-talk call. The phone's bar (over the composer in a room) keeps the room, Mute,
	// settings and Leave, with a big Hold to talk in a crew room; Deafen is in the rail only. Muted and Deafened are words beside icons, never colour alone.
	// It is part of the layout, not an overlay, so it never covers a toast, tour or moment. Shows a
	// calm line when joining failed or voice is resting for the month, and nothing otherwise.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import { roomHref } from '#lib/chat-ui.js';
	import Sheet from '../ui/Sheet.svelte';
	import { voice } from '#lib/voice-client.svelte.js';
	import VoiceTalk from './VoiceTalk.svelte';
	import VoiceSection from './settings/VoiceSection.svelte';

	let { compact = false }: { compact?: boolean } = $props();
	let settingsOpen = $state(false);

	const stateWord = $derived(
		voice.status === 'asking'
			? 'Waiting for the microphone'
			: voice.status === 'connecting'
				? 'Connecting'
				: voice.quality === 'Connecting'
					? 'Connected'
					: `Connection: ${voice.quality.toLowerCase()}`
	);
	const busy = $derived(voice.status === 'asking' || voice.status === 'connecting');
	const shown = $derived(!!voice.room || busy);
	// The name opens the call view in its room ("Voice connected" in Discord's words).
	function openCall() {
		const room = voice.room;
		if (!room) return;
		voice.stageOpen = true;
		if ((page.data.room as { id?: string } | undefined)?.id !== room) void goto(roomHref(room));
	}
</script>

{#if shown}
	<section class="vbar" class:compact aria-label="Voice call">
		<button type="button" class="info" disabled={!voice.room} onclick={openCall}>
			<Icon name="waveform" size={16} stroke={2.2} />
			<p class="where">
				<strong>{voice.label || 'Voice'}</strong>
				<span class="st" aria-live="polite">
					{stateWord}{#if voice.deafened}, deafened{:else if voice.muted}, muted{/if}
				</span>
			</p>
			<span class="visually-hidden">, open the call</span>
		</button>
		{#if voice.room && voice.ptt}
			<div class="talkrow"><VoiceTalk big={compact} /></div>
		{/if}
		<div class="ctl">
			<button
				type="button"
				class="vb"
				aria-pressed={voice.muted}
				aria-label={voice.muted ? 'Unmute' : 'Mute'}
				title={voice.muted ? 'Unmute' : 'Mute'}
				disabled={!voice.room}
				onclick={() => voice.toggleMute()}
			>
				<Icon name={voice.muted ? 'mic-off' : 'mic'} size={18} stroke={2.2} />
			</button>
			{#if !compact}
				<button
					type="button"
					class="vb"
					aria-pressed={voice.deafened}
					aria-label={voice.deafened ? 'Undeafen' : 'Deafen'}
					title={voice.deafened ? 'Undeafen' : 'Deafen'}
					disabled={!voice.room}
					onclick={() => voice.toggleDeafen()}
				>
					<Icon name={voice.deafened ? 'headphones-off' : 'headphones'} size={18} stroke={2.2} />
				</button>
			{/if}
			<button
				type="button"
				class="vb"
				aria-label="Voice settings"
				title="Voice settings"
				onclick={() => (settingsOpen = true)}
			>
				<Icon name="sliders" size={18} stroke={2.2} />
			</button>
			<button
				type="button"
				class="vb leave"
				aria-label="Leave voice"
				title="Leave voice"
				onclick={() => voice.leave()}
			>
				<Icon name="phone-off" size={18} stroke={2.2} />
			</button>
		</div>
	</section>
{:else if voice.problem}
	<p class="vnote" role="status">{voice.problem}</p>
{/if}

<Sheet bind:open={settingsOpen} title="Voice settings" side="right">
	<VoiceSection />
</Sheet>

<style>
	.vbar {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-3);
		border-top: 1px solid var(--ln); /* raw-ok: a hairline over the voice bar */
		background: var(--sf);
	}
	.info {
		min-height: var(--tap);
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		text-align: start;
		cursor: pointer;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
		color: var(--ink2);
	}
	.info:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
		border-radius: var(--r-sm);
	}
	.where {
		display: grid;
		min-width: 0;
		margin: 0;
	}
	.where strong {
		overflow: hidden;
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.st {
		font-size: var(--t-xs);
	}
	.talkrow {
		display: grid;
	}
	.ctl {
		display: flex;
		gap: var(--s-1);
	}
	.vb {
		display: inline-flex;
		flex: 1;
		align-items: center;
		justify-content: center;
		gap: var(--s-1);
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-btn);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-xs);
		font-weight: var(--w-medium);
		cursor: pointer;
	}
	.vb:hover:not(:disabled) {
		background: var(--sf2);
	}
	.vb[aria-pressed='true'] {
		background: var(--sf2);
		box-shadow: var(--ring-firm);
	}
	.vb:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: calc(var(--ring-w-2) * -1);
	}
	.vb:disabled {
		opacity: 0.5; /* raw-ok: not ready while connecting */
		cursor: default;
	}
	.vb.leave {
		flex: none;
	}
	.vnote {
		margin: 0;
		padding: var(--s-2) var(--s-3);
		border-top: 1px solid var(--ln); /* raw-ok: a hairline over the note */
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	/* One row on a phone: name and word, then the buttons. */
	.compact {
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		border-top: 0;
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the phone's voice bar */
	}
	.compact .talkrow {
		grid-column: 1 / -1;
		order: 3;
	}
	.compact .vb {
		flex: none;
	}
	@media (prefers-reduced-motion: no-preference) {
		.vb {
			transition: background var(--dur-1) var(--ease-out);
		}
	}
</style>
