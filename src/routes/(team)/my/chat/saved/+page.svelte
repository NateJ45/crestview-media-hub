<script lang="ts">
	import { invalidate } from '$app/navigation';
	import SavedList from '#lib/components/chat/SavedList.svelte';
	import { saveMessageMark } from '#lib/chat-me.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	async function remove(id: number) {
		if (!(await saveMessageMark(id, false))) await invalidate('chat:saved');
	}
</script>

<svelte:head><title>Saved · Chat</title></svelte:head>

<SavedList items={data.saved} back={{ href: '/my/chat', label: 'Rooms' }} onremove={remove} />
