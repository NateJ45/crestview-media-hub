<script lang="ts">
	import ChatRoom from '#lib/components/chat/ChatRoom.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.room.label} · Chat</title></svelte:head>

{#key data.room.id}
	<ChatRoom room={data.room} sunday={data.crewRoom} />
{/key}
