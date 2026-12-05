<script lang="ts">
	import VoiceRoom from '#lib/components/chat/VoiceRoom.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.room.label} · Chat</title></svelte:head>

<!-- The room, or its call view with the room beside it while this person is in its call. -->
{#key data.room.id}
	<VoiceRoom room={data.room} sunday={data.crewRoom} />
{/key}
