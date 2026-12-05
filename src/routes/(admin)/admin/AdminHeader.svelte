<script lang="ts">
	// The top of every coordinator page: the page's title and lede from nav.ts, the page's own
	// meta and actions, and the view tabs for its destination (admin-nav.ts) when there
	// is more than one view. The rota sync state is in the shell (the
	// sidebar foot and the phone header), not here.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { PageHeader, Tabs } from '#lib/components/ui/index.js';
	import type { Action, MenuItem } from '#lib/components/ui/action.js';
	import { adminGroupOf, adminGroupsFor, currentAdminPage } from './nav.js';

	let {
		title,
		lede,
		status,
		back,
		hideTabs = false,
		meta: metaExtra,
		actions,
		primary,
		menu,
		phoneMenu,
		phoneLede = true,
		sem
	}: {
		/** One short line of state under the title. */
		status?: string;
		/** A link to the list this page belongs to. */
		back?: { href: string; label: string };
		/** A page with tabs of its own (the person page) leaves out the destination's tabs. */
		hideTabs?: boolean;
		/** No longer shown here (the shell carries the sync state); pages may still pass it. */
		syncedAt?: string;
		/** Overrides the title from nav.ts on screen (the overview's greeting). */
		title?: string;
		lede?: string;
		meta?: Snippet;
		actions?: Snippet;
		/** The page's one job (PageHeader): docked by the thumb on a phone, filled from 640px. */
		primary?: Action;
		/** Everything else, behind "More" (PageHeader). */
		menu?: MenuItem[];
		/** PageHeader: the wide buttons, behind the phone's title-row "More". */
		phoneMenu?: MenuItem[];
		/** PageHeader: false leaves the lede off a phone. */
		phoneLede?: boolean;
		/** PageHeader: the tile's key; `null` when the header carries a person's avatar instead. */
		sem?: string | null;
	} = $props();

	const current = $derived(currentAdminPage(page.url.pathname));
	// The tabs of this page's destination that this person may open.
	const tabs = $derived(
		adminGroupsFor(page.data.myRoles).find((g) => g.key === adminGroupOf(page.url.pathname))
			?.tabs ?? []
	);
</script>

<svelte:head>
	<title
		>{current.href === '/admin' ? current.title : `${current.title} · Leaders`} · Crestview Media Team</title
	>
</svelte:head>

<PageHeader
	title={title ?? current.title}
	lede={lede ?? current.lede}
	{status}
	{back}
	{actions}
	{primary}
	{menu}
	{phoneMenu}
	{phoneLede}
	{sem}
	meta={metaExtra}
/>
{#if tabs.length > 1 && !hideTabs}
	<div class="adm-tabs">
		<Tabs
			tour="page-tabs"
			items={tabs.map((t) => ({ ...t, tour: t.href === '/admin/draft' ? 'tab-draft' : undefined }))}
			current={current.href}
			label="Views"
		/>
	</div>
{/if}

<style>
	.adm-tabs {
		margin: calc(var(--s-2) * -1) 0 var(--s-6);
	}
</style>
