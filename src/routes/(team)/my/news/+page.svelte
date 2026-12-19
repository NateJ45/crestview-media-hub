<script lang="ts">
	// Team news: short updates from the leaders. Pinned posts lead as featured cards, then rows
	// under date headings; the filters, search and sort live in the address (NewsFeed, DESIGN.md
	// "Team news page"). "Write team news" is in the header menu (by capability).
	import { page } from '$app/state';
	import { PageHeader } from '#lib/components/ui/index.js';
	import NewsFeed from '#lib/components/team/NewsFeed.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const fresh = $derived(data.items.filter((n) => n.unread).length);
	const status = $derived(
		!data.items.length
			? undefined
			: fresh
				? `${fresh} new`
				: `${data.items.length} ${data.items.length === 1 ? 'update' : 'updates'}`
	);
</script>

<svelte:head><title>Team news · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Team news"
		{status}
		back={page.data.chatOn ? { href: '/my/chat', label: 'Chat' } : undefined}
		menu={data.canEdit
			? [{ label: 'Write team news', href: '/admin/news', icon: 'edit' }]
			: undefined}
	/>

	<NewsFeed items={data.items} today={data.today} showMine={data.showMine} myTeams={data.myTeams} />
</div>
