<script lang="ts">
	// The top of every coordinator page: the page's title and lede from nav.ts, the page's own
	// meta and actions, and the view tabs for its destination (admin-nav.ts) when there
	// is more than one view. The rota sync state is in the shell (the
	// sidebar foot and the phone header), not here.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { PageHeader } from '#lib/components/ui/index.js';
	import AdminViewTabs from '#lib/components/AdminViewTabs.svelte';
	import HubBack from '#lib/components/HubBack.svelte';
	import type { Action, MenuItem } from '#lib/components/ui/action.js';
	import { adminViews, currentAdminPage } from './nav.js';
	import { flagsWithDesk, pageTeam } from '#lib/admin-nav.js';
	import { WORKSPACE_LABELS, workspaceTeams } from '#lib/team-focus.js';
	import { isHubPage } from '#lib/lead-nav.js';
	type DeskData = Parameters<typeof flagsWithDesk>[2];

	let {
		title,
		lede,
		status,
		back,
		hideTabs = false,
		quiet = false,
		meta: metaExtra,
		actions,
		primary,
		menu,
		phoneMenu,
		phoneLede = true,
		sem,
		noTeam = false
	}: {
		/** One short line of state under the title. */
		status?: string;
		/** A link to the list this page belongs to. */
		back?: { href: string; label: string };
		/** A page with tabs of its own (the person page) leaves out the destination's tabs. */
		hideTabs?: boolean;
		/** The queue's quiet header (Needs you): no tab strip, no intro sentence, no team line. */
		quiet?: boolean;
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
		/** A record's page leaves the team line off (the list it belongs to already says it). */
		noTeam?: boolean;
	} = $props();

	const current = $derived(currentAdminPage(page.url.pathname));
	// A sub-page (a Content edit page) has no tab: it gets a way back instead.
	const views = $derived(
		adminViews(
			page.data.myRoles,
			page.url.pathname,
			flagsWithDesk(page.data.myRoles, page.url.pathname, page.data as DeskData)
		)
	);
	// Which team the page is for (DESIGN.md "Which team a page is for"): AV and Creative each have
	// their own Overview, Sundays, People and so on, so someone in two or more workspaces sees the
	// team's name (its icon, colour and word) on its own line over the title. One team: nothing to tell apart.
	const team = $derived(
		workspaceTeams(page.data.myRoles).length > 1 ? pageTeam(page.url.pathname) : null
	);
	// The tab says what the screen says: a page that names its own title (a person, a checklist, a
	// list) puts that name in the tab too. The overview keeps its plain name, not the greeting.
	const tabName = $derived(title ?? current.title);
</script>

<svelte:head>
	<title
		>{current.href === '/admin'
			? current.title
			: `${tabName} · ${team ? `${WORKSPACE_LABELS[team]} ` : ''}${isHubPage(page.url.pathname) ? 'Hub settings' : 'Lead'}`}
		· Crestview Media &amp; Worship</title
	>
</svelte:head>

{#if !quiet && !(back ?? views.back)}<HubBack />{/if}
<PageHeader
	title={title ?? current.title}
	lede={quiet ? undefined : lede}
	{status}
	back={back ?? views.back ?? undefined}
	{actions}
	{primary}
	{menu}
	{phoneMenu}
	{phoneLede}
	sem={quiet ? null : sem}
	meta={metaExtra}
	team={quiet || noTeam ? null : team}
/>
{#if !hideTabs && !quiet}
	<div class="adm-tabs">
		<AdminViewTabs />
	</div>
{/if}

<style>
	.adm-tabs {
		margin: calc(var(--s-2) * -1) 0 var(--s-6);
	}
</style>
