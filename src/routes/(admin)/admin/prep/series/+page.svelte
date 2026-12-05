<script lang="ts">
	// The sermon series calendar for leaders (docs/REFERENCE.md "Sunday prep"); the page is PrepSeries.
	import PrepSeries from '#lib/components/content/PrepSeries.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PrepSeries {data} {form} />
