<script lang="ts">
	// Training links: pick one of the lists to edit. Each row is one link to its editor; a chip says
	// whether it is live, still the built-in list, or has changes waiting.
	import type { Snippet } from 'svelte';
	import { Toolbar } from '#lib/components/ui/index.js';
	import ListIndex, { type IndexGroup } from '#lib/components/content/ListIndex.svelte';
	import { fmtAgo } from '#lib/admin-format.js';
	import type { LinksData } from '#lib/server/academy-editing-read.js';

	let {
		data,
		lead
	}: {
		data: LinksData;
		/** The page's kind menu. */
		lead: Snippet;
	} = $props();

	type L = (typeof data.lists)[number];
	const row = (l: L) => ({
		key: l.key,
		title: l.title,
		href: `/admin/content/links/${l.key}`,
		hint: l.hint,
		where: l.where,
		edited:
			l.by && l.at ? `${l.by}, ${fmtAgo(l.at).replace(/^[A-Z]/, (c) => c.toLowerCase())}` : '',
		live: l.live,
		unpublished: l.unpublished
	});
	const groups: IndexGroup[] = $derived([
		{ key: 'links', label: 'Lists of links', sem: 'academy', rows: data.lists.map(row) }
	]);
</script>

<Toolbar label="Academy editing">
	{#snippet start()}{@render lead()}{/snippet}
</Toolbar>

<ListIndex {groups} />
