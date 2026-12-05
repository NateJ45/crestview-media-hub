<script lang="ts">
	// The announcement loop on the projector (docs/REFERENCE.md "Sunday prep"); the page is LoopPlayer.
	import LoopPlayer from '#lib/components/content/LoopPlayer.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<LoopPlayer {data} />
