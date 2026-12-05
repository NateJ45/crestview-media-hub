<script lang="ts">
	import StoryRecap from '#lib/components/team/StoryRecap.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Your {data.story.range} · Crestview Media Team</title></svelte:head>

<StoryRecap story={data.story} />
