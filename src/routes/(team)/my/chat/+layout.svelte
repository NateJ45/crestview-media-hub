<script lang="ts">
	// The Chat place: the frame (rail, main slot, Jump to) is `ChatFrame`; its words are in
	// DESIGN.md "Chat".
	import { untrack } from 'svelte';
	import ChatFrame from '#lib/components/chat/ChatFrame.svelte';
	import { quietUnread, railSettled } from '#lib/chat-seen.svelte.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	// A room this person has just read shows no count at once (chat-seen.svelte.ts); the list's
	// own data catches up once they have settled, and then replaces the note.
	$effect(() => {
		void data.chatRooms;
		untrack(railSettled);
	});
	const rooms = $derived(quietUnread(data.chatRooms.rooms));
	const directs = $derived(data.chatRooms.dms ? quietUnread(data.chatRooms.dms) : null);
</script>

<ChatFrame {rooms} mayCreate={data.chatRooms.mayCreate} mayAsk={data.chatRooms.mayAsk} {directs}>
	{@render children()}
</ChatFrame>
