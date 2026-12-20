<script lang="ts">
	// Search upkeep: the misses, the guide gaps, the words that mean the same and picture text to
	// check (the old /admin/search, `SearchUpkeep`).
	import SearchUpkeep from '#lib/components/search/SearchUpkeep.svelte';
	import UpkeepHead from './UpkeepHead.svelte';
	import type { SearchData } from './types.js';

	let { data, message }: { data: SearchData; message: string | null } = $props();
</script>

<UpkeepHead view="search" views={data.views} />

<SearchUpkeep data={data.search} {message} header={false} />
