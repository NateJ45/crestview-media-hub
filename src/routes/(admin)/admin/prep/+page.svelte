<script lang="ts">
	// What we need for each Sunday (docs/REFERENCE.md "Sunday prep"); the page is PrepNeeds.
	import PrepNeeds from '#lib/components/content/PrepNeeds.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PrepNeeds {data} {form} />
