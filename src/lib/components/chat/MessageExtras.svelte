<script lang="ts">
	// What a message carries besides its words (build A2, DESIGN.md "Files in chat"): files (the
	// picture mosaic, file rows, voice messages), the link card, a poll and an event card. Every
	// action goes through the room's feed, so the hub re-checks it; this only draws and asks.
	import { page } from '$app/state';
	import type { ChatMessage } from '#lib/chat.js';
	import type { Feed } from '#lib/chat-client.svelte.js';
	import ChatFiles from './ChatFiles.svelte';
	import EventCard from './EventCard.svelte';
	import LinkPreview from './LinkPreview.svelte';
	import PollCard from './PollCard.svelte';

	let {
		m,
		feed,
		onopen
	}: {
		m: ChatMessage;
		feed: Feed;
		/** Open a picture (by id) in the room's viewer. */
		onopen?: (id: string, from: HTMLElement) => void;
	} = $props();
	// Settings, "Link previews": off hides the card, never the link in the words.
	const linkPreviewsOn = $derived(
		(page.data.chatMe as { prefs?: { linkPreviews?: boolean } } | undefined)?.prefs
			?.linkPreviews !== false
	);
</script>

{#if m.files?.length}
	<ChatFiles files={m.files} who={m.who} {onopen} ontranscript={(id) => feed.transcript(id)} />
{/if}
{#if m.poll}
	<PollCard
		poll={m.poll}
		onvote={(o) => feed.vote(m.id, o)}
		onsuggest={(l) => feed.suggest(m.id, l)}
		onclose={() => feed.closePoll(m.id)}
	/>
{/if}
{#if m.card}
	<EventCard card={m.card} onanswer={(a, c) => feed.answer(m.id, a, c)} />
{/if}
{#if m.preview && linkPreviewsOn}
	<LinkPreview preview={m.preview} onremove={() => void feed.unpreview(m.id)} />
{/if}
