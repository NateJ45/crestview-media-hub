<script lang="ts">
	// /my/chat: from 1024px the main slot shows "Mentions and replies" beside the rail; on a phone
	// this route is the room list alone (the layout hides the main slot).
	import MentionList from '#lib/components/chat/MentionList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<MentionList items={data.items} />
