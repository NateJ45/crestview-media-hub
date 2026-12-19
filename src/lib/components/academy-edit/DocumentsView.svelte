<script lang="ts">
	// Documents and manuals, one kind of Academy editing: one toolbar (the kind menu, a search and
	// the views), what volunteers flagged as out of date (FlagList), then every document (AdminList).
	// The two buttons that were in the old header ("Add to the library", "See it as the team does")
	// are the page header's.
	import type { Snippet } from 'svelte';
	import AdminList from '#lib/components/library/AdminList.svelte';
	import FlagList from '#lib/components/library/FlagList.svelte';
	import type { DocumentsData } from '#lib/server/academy-editing-read.js';

	let {
		data,
		message = null,
		lead
	}: {
		data: DocumentsData;
		message?: string | null;
		/** The page's kind menu, first in the toolbar. */
		lead: Snippet;
	} = $props();
</script>

{#snippet flags()}
	<FlagList flags={data.flags} action="?/stillRightDocument" />
{/snippet}

<AdminList
	{data}
	{message}
	{lead}
	before={flags}
	listHref="/admin/wiki?kind=documents"
	unarchiveAction="?/unarchiveDocument"
/>
