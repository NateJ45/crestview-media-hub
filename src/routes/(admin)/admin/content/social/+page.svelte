<script lang="ts">
	// Social lists: pick one of the lists to edit. Each row is one link to its editor; a chip
	// says whether it is live, still the built-in list, or has changes waiting.
	import ListIndex, { type IndexGroup } from '#lib/components/content/ListIndex.svelte';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type L = (typeof data.lists)[number];
	const row = (l: L) => ({
		key: l.key,
		title: l.title,
		href: `/admin/content/social/${l.key}`,
		hint: l.hint,
		where: l.where,
		edited:
			l.by && l.at ? `${l.by}, ${fmtAgo(l.at).replace(/^[A-Z]/, (c) => c.toLowerCase())}` : '',
		live: l.live,
		unpublished: l.unpublished
	});
	// Grouped by what a person is looking for, so fourteen lists read as four short ones.
	const GROUPS: { key: string; label: string; keys: string[] }[] = [
		{
			key: 'check',
			label: 'Checklists before posting',
			keys: ['reel', 'carousel', 'photo-dump', 'event', 'graphic']
		},
		{ key: 'words', label: 'Words to borrow', keys: ['hooks', 'captions'] },
		{
			key: 'playbook',
			label: 'Rules and playbook',
			keys: ['policy', 'formats', 'audiences', 'voice']
		},
		{ key: 'youth', label: 'Youth account', keys: ['youth-check', 'youth-hooks', 'youth-worry'] }
	];
	const groups: IndexGroup[] = $derived.by(() => {
		const placed = new Set(GROUPS.flatMap((g) => g.keys));
		const rest = data.lists.filter((l) => !placed.has(l.key));
		return [
			...GROUPS.map((g) => ({
				key: g.key,
				label: g.label,
				sem: 'social',
				rows: g.keys.flatMap((k) => data.lists.filter((l) => l.key === k)).map(row)
			})),
			// A list added later still shows, under its own heading, until it is given a group.
			...(rest.length
				? [{ key: 'more', label: 'More lists', sem: 'social', rows: rest.map(row) }]
				: [])
		].filter((g) => g.rows.length);
	});
</script>

<AdminHeader status="{data.lists.length} lists for the social desk" />

<ListIndex {groups} />
