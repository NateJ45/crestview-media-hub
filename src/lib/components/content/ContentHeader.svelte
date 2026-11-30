<script lang="ts">
	// The top of a coordinator page on the new templates: the page's title and lede from the
	// admin nav, ONE status line, the page's one action, and the view tabs of its destination
	// (admin-nav.ts) when there is more than one.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { PageHeader, Tabs } from '#lib/components/ui/index.js';
	import { adminGroupOf, adminGroupsFor, currentAdminPage } from '#lib/admin-nav.js';

	let {
		title,
		lede,
		status,
		primary
	}: {
		/** Overrides the title from the admin nav. */
		title?: string;
		lede?: string;
		status?: string;
		primary?: Snippet;
	} = $props();

	const current = $derived(currentAdminPage(page.url.pathname));
	const viewTabs = $derived(
		adminGroupsFor(page.data.myRoles).find((g) => g.key === adminGroupOf(page.url.pathname))
			?.tabs ?? []
	);
</script>

<svelte:head>
	<title>{current.title} · Coordinators · Crestview Media Team</title>
</svelte:head>

<PageHeader title={title ?? current.title} lede={lede ?? current.lede} {status} actions={primary}>
	{#snippet tabs()}
		{#if viewTabs.length > 1}<Tabs
				tour="page-tabs"
				items={viewTabs}
				current={current.href}
				label="Views"
			/>{/if}
	{/snippet}
</PageHeader>
