<script lang="ts">
	// The sermon series calendar, read only (docs/REFERENCE.md "Sunday prep"); the page is SeriesCards.
	import SeriesCards from '#lib/components/content/SeriesCards.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<SeriesCards {data} />
