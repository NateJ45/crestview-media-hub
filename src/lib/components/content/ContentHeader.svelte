<script lang="ts">
	// The top of a coordinator page on the new templates: the page's title and lede from the
	// admin nav, ONE status line, the page's one action, and the view tabs of its destination
	// (admin-nav.ts) when there is more than one.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { PageHeader } from '#lib/components/ui/index.js';
	import AdminViewTabs from '../AdminViewTabs.svelte';
	import HubBack from '../HubBack.svelte';
	import { adminViews, currentAdminPage, flagsWithDesk } from '#lib/admin-nav.js';
	type DeskData = Parameters<typeof flagsWithDesk>[2];

	let {
		title,
		lede,
		status,
		primary,
		back
	}: {
		/** Overrides the title from the admin nav. */
		title?: string;
		lede?: string;
		status?: string;
		primary?: Snippet;
		/** A way back for a page that is no tab of its own (the announcement slides); else the nav's. */
		back?: { href: string; label: string };
	} = $props();

	const current = $derived(currentAdminPage(page.url.pathname));
	const views = $derived(
		adminViews(
			page.data.myRoles,
			page.url.pathname,
			flagsWithDesk(page.data.myRoles, page.url.pathname, page.data as DeskData)
		)
	);
</script>

<svelte:head>
	<title>{current.title} · Hub settings · Crestview Media &amp; Worship</title>
</svelte:head>

{#if !(back ?? views.back)}<HubBack />{/if}
<PageHeader
	title={title ?? current.title}
	{lede}
	{status}
	actions={primary}
	back={back ?? views.back ?? undefined}
>
	{#snippet tabs()}
		<AdminViewTabs />
	{/snippet}
</PageHeader>
