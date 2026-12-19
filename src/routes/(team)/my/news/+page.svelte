<script lang="ts">
	// Team news: short updates from the leaders. Pinned posts lead as featured cards, then rows
	// under date headings; the filters, search and sort live in the address (NewsFeed, DESIGN.md
	// "Team news page"). A leader who may write news also has the list of every item (drafts and
	// the archive) one step away at `?manage=1`, with "Write news" in the header.
	import { page } from '$app/state';
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import NewsFeed from '#lib/components/team/NewsFeed.svelte';
	import NewsManage from '#lib/components/team/NewsManage.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const managing = $derived(!!data.manage && page.url.searchParams.get('manage') === '1');
	let startOpen = $state(false);
	const fresh = $derived(data.items.filter((n) => n.unread).length);
	const status = $derived(
		managing
			? `${data.manage?.items.length ?? 0} published or drafted${data.manage?.archived.length ? `, ${data.manage.archived.length} archived` : ''}.`
			: !data.items.length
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
		back={managing
			? { href: '/my/news', label: 'Team news' }
			: page.data.chatOn
				? { href: '/my/chat', label: 'Chat' }
				: undefined}
		menu={data.manage && !managing
			? [{ label: 'Manage team news', href: '?manage=1', icon: 'edit' }]
			: undefined}
	>
		{#snippet actions()}
			{#if managing && data.manage?.canStart}
				<Button type="button" icon="plus" onclick={() => (startOpen = true)}>Write news</Button>
			{/if}
		{/snippet}
	</PageHeader>

	{#if managing && data.manage}
		<NewsManage manage={data.manage} {form} bind:startOpen />
	{:else}
		<NewsFeed
			items={data.items}
			today={data.today}
			showMine={data.showMine}
			myTeams={data.myTeams}
		/>
	{/if}
</div>
