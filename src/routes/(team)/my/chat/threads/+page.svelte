<script lang="ts">
	import ThreadsList from '#lib/components/chat/ThreadsList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<ThreadsList {data} />
