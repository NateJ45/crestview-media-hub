<script lang="ts">
	import { page } from '$app/state';
	import StoryRecap from '#lib/components/team/StoryRecap.svelte';
	import { storyRange } from '#lib/story.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// The range is the URL's ?range=, read here: both stories are already on the page, so the
	// switch never waits for the server.
	const story = $derived(data.stories[storyRange(page.url.searchParams.get('range'))]);
</script>

<svelte:head><title>Your {story.range} · Crestview Media &amp; Worship</title></svelte:head>

<StoryRecap {story} />
