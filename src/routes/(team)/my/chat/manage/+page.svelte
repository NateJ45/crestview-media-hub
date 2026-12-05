<script lang="ts">
	import ChatManage from '#lib/components/chat/ChatManage.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Rooms and shelf · Chat</title></svelte:head>

<ChatManage {data} {form} />
