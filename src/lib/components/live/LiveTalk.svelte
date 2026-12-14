<script lang="ts">
	// Crew voice on the live cue screen (docs/REFERENCE.md "Team chat", "Voice"; DESIGN.md "Live Sunday" and
	// "Chat"): for someone who may open this service's crew room while voice is on, a compact "Crew
	// voice" button joins that room's call, then becomes Hold to talk (push to talk is the crew
	// default) with Leave beside it. Drawn only when the hub says so (/my/chat/live finds the room and
	// /my/chat/voice lists it); otherwise nothing, and the cue screen is unchanged. It sits in the
	// live bar, never over the cues: no pulse, no sound, no overlay of its own.
	import { serviceName } from '#lib/catalog.js';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Button from '../ui/Button.svelte';
	import IconButton from '../ui/IconButton.svelte';
	import VoiceTalk from '../chat/VoiceTalk.svelte';
	import { voice } from '#lib/voice-client.svelte.js';

	let { service }: { service: string } = $props();

	let room = $state<{ id: string; label: string } | null>(null);

	onMount(() => {
		let release: (() => void) | undefined;
		let unwatch: (() => void) | undefined;
		let gone = false;
		void (async () => {
			try {
				const res = await fetch(`/my/chat/live?service=${encodeURIComponent(service)}`, {
					headers: { accept: 'application/json' }
				});
				if (!res.ok) return;
				const d = (await res.json()) as { room: { id: string }; service: string };
				const v = await fetch(`/my/chat/voice?rooms=${encodeURIComponent(d.room.id)}`, {
					headers: { accept: 'application/json' }
				});
				if (!v.ok) return;
				const vd = (await v.json()) as { rooms: Record<string, unknown> };
				if (gone || !(d.room.id in vd.rooms)) return;
				room = { id: d.room.id, label: `${serviceName(d.service)} crew` };
				// This button controls this crew room's call only: another call is left.
				release = voice.mount(d.room.id);
				unwatch = voice.watch([d.room.id], page.data.realtimeUrl as string | undefined);
			} catch {
				// Offline or voice off: nothing drawn.
			}
		})();
		return () => {
			gone = true;
			unwatch?.();
			release?.();
		};
	});

	const inCall = $derived(!!room && voice.room === room.id);
	const busy = $derived(voice.status === 'asking' || voice.status === 'connecting');
</script>

{#if room}
	<span class="ltalk">
		{#if inCall}
			{#if voice.ptt}
				<VoiceTalk compact />
			{:else}
				<IconButton
					icon={voice.muted ? 'mic-off' : 'mic'}
					label={voice.muted ? 'Unmute, you are muted' : 'Mute'}
					aria-pressed={voice.muted}
					onclick={() => voice.toggleMute()}
				/>
			{/if}
			<IconButton icon="phone-off" label="Leave crew voice" onclick={() => voice.leave()} />
		{:else if voice.resting}
			<span class="rest">{voice.resting}</span>
		{:else}
			<Button
				variant="secondary"
				size="sm"
				icon="mic"
				{busy}
				aria-describedby="ltalk-why"
				title="Uses your microphone. Sound only, nothing is recorded."
				onclick={() => room && voice.join(room.id, room.label)}
			>
				<span class="lt-word">Crew voice</span>
			</Button>
			<span id="ltalk-why" class="visually-hidden">
				Joins the crew's voice call. Your browser asks to use your microphone. Sound only, nothing
				is recorded. Hold Talk to speak.
			</span>
		{/if}
	</span>
{/if}

<style>
	.ltalk {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--s-1);
	}
	.rest {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	@media (max-width: 719.98px) {
		.lt-word {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
</style>
