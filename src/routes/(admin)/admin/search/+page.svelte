<script lang="ts">
	import SearchUpkeep from '#lib/components/search/SearchUpkeep.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<SearchUpkeep {data} message={form?.message ?? null} />
