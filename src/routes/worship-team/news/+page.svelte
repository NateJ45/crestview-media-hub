<script lang="ts">
	// Worship news: the same page as every team's news (NewsFeed, DESIGN.md "Team news page"),
	// only the address of a post differs. The worship leader also has the list of their items
	// (drafts and the archive) at `?manage=1`, with "Write news" in the header.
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

<svelte:head><title>Worship news · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Worship news"
		{status}
		back={managing
			? { href: '/worship-team/news', label: 'Worship news' }
			: page.data.chatOn
				? { href: '/my/chat', label: 'Chat' }
				: undefined}
		menu={data.manage && !managing
			? [{ label: 'Manage worship news', href: '?manage=1', icon: 'edit' }]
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
			base="/worship-team/news"
		/>
	{/if}
</div>
