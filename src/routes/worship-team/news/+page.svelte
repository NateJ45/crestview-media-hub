<script lang="ts">
	// Worship news: the same page as every team's news (NewsFeed, DESIGN.md "Team news page"),
	// only the address of a post differs.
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

<svelte:head><title>Worship news · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Worship news"
		{status}
		back={page.data.chatOn ? { href: '/my/chat', label: 'Chat' } : undefined}
		menu={data.canEdit
			? [{ label: 'Write worship news', href: '/admin/news', icon: 'edit' }]
			: undefined}
	/>

	<NewsFeed
		items={data.items}
		today={data.today}
		showMine={data.showMine}
		base="/worship-team/news"
	/>
</div>
