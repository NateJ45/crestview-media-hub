<script lang="ts">
	// The Chat place (README "Team chat", DESIGN.md "Chat"). From 1024px a room rail beside the
	// main slot, filling the page panel with no page scroll (each column scrolls inside). Below
	// 1024px it is two screens: /my/chat is the room list alone, and any other chat route shows its
	// own screen with the rail hidden. Ctrl or Cmd K inside Chat opens "Jump to" instead of the
	// site search (this frame catches it first).
	import { page } from '$app/state';
	import type { Snippet } from 'svelte';
	import type { RoomItem } from '#lib/chat-ui.js';
	import type { TeamId } from '#lib/teams.js';
	import JumpTo from './JumpTo.svelte';
	import RoomRail from './RoomRail.svelte';
	import VoiceBar from './VoiceBar.svelte';
	import { voice } from '#lib/voice-client.svelte.js';

	let {
		rooms,
		mayCreate,
		children,
		mayAsk = false
	}: {
		rooms: RoomItem[];
		mayCreate: (TeamId | 'everyone')[];
		children: Snippet;
		/** Not a leader: the rail offers "Ask the leaders". */
		mayAsk?: boolean;
	} = $props();

	// Voice (README "Team chat", "Voice"): this frame is a voice surface, so the call lives while
	// Chat is open and ends when the person leaves it (the live cue screen's Talk is the other one).
	const voiceRooms = $derived((page.data.voice as { rooms: string[] } | null)?.rooms ?? null);
	$effect(() => voice.mount());
	$effect(() => {
		if (voiceRooms) return voice.watch(voiceRooms, page.data.realtimeUrl as string | undefined);
	});

	// In the call's own room the bar sits over the composer instead (ChatRoom).
	const ownBar = $derived(
		!!voice.room && (page.data.room as { id?: string } | undefined)?.id === voice.room
	);
	const isIndex = $derived(page.url.pathname.replace(/\/$/, '') === '/my/chat');
	let jumpOpen = $state(false);

	// Below 1024px the phone header scrolls with the page and its height changes with the text
	// size, so the frame measures where it starts and fills the rest above the tab bar.
	function fill(el: HTMLElement) {
		const set = () => {
			const top = el.getBoundingClientRect().top + window.scrollY;
			el.style.setProperty('--chat-top', `${Math.max(0, Math.round(top))}px`);
		};
		set();
		window.addEventListener('resize', set);
		return { destroy: () => window.removeEventListener('resize', set) };
	}

	function key(e: KeyboardEvent) {
		if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			e.stopImmediatePropagation();
			jumpOpen = true;
		}
	}
</script>

<svelte:window onkeydowncapture={key} />
<svelte:head><title>Chat</title></svelte:head>

<div class="chat" class:index={isIndex} use:fill>
	<aside class="side">
		<RoomRail {rooms} {mayCreate} {mayAsk} onjump={() => (jumpOpen = true)} />
	</aside>
	<div class="main">
		{#if voiceRooms && !ownBar}<div class="vphone"><VoiceBar compact /></div>{/if}
		{@render children()}
	</div>
</div>

<JumpTo bind:open={jumpOpen} {rooms} />

<style>
	.chat {
		display: flex;
		flex-direction: column;
		height: calc(100dvh - var(--chat-top, 0px) - var(--above-bar));
		min-height: 0;
		background: var(--sf);
	}
	.side {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		background: var(--page);
	}
	.main {
		flex: 1;
		min-height: 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	/* A phone shows one screen at a time: the room list, or the page that was opened. */
	.chat.index .main,
	.chat:not(.index) .side {
		display: none;
	}
	@media (min-width: 1024px) {
		.vphone {
			display: none;
		}
		.chat {
			display: grid;
			grid-template-columns: calc(var(--s-16) * 4.25) minmax(0, 1fr);
			height: calc(100dvh - 2 * var(--frame) - var(--rail-h));
		}
		.chat.index .main,
		.chat:not(.index) .side {
			display: flex;
		}
		.side {
			border-inline-end: 1px solid var(--ln); /* raw-ok: a hairline between the rail and the room */
		}
	}
</style>
