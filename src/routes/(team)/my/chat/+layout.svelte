<script lang="ts">
	// The Chat place: the frame (rail, main slot, Jump to) is `ChatFrame`; its words are in
	// DESIGN.md "Chat".
	import ChatFrame from '#lib/components/chat/ChatFrame.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<ChatFrame
	rooms={data.chatRooms.rooms}
	mayCreate={data.chatRooms.mayCreate}
	mayAsk={data.chatRooms.mayAsk}
	directs={data.chatRooms.dms}
>
	{@render children()}
</ChatFrame>
