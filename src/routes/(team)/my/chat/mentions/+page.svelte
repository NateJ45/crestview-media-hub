<script lang="ts">
	import MentionList from '#lib/components/chat/MentionList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<MentionList items={data.items} back={{ href: '/my/chat', label: 'Rooms' }} />
