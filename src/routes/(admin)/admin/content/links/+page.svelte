<script lang="ts">
	// Training links: pick one of the lists to edit. Each row is one link to its editor; a
	// chip says whether it is live, still the built-in list, or has changes waiting.
	import ListIndex, { type IndexGroup } from '#lib/components/content/ListIndex.svelte';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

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

<AdminHeader status="{data.lists.length} lists of links" />

<ListIndex {groups} />
