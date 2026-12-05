<script lang="ts">
	// The announcement loop for leaders (README "Sunday prep"); the page is PrepLoop.
	import PrepLoop from '#lib/components/content/PrepLoop.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PrepLoop {data} {form} />
