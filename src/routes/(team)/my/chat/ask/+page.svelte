<script lang="ts">
	// "Ask the leaders" before the first message (docs/REFERENCE.md "Team chat"): the screen is `AskStart`.
	import AskStart from '#lib/components/chat/AskStart.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Ask the leaders · Chat</title></svelte:head>

<AskStart prompts={data.prompts} body={form?.body ?? ''} message={form?.message ?? null} />
