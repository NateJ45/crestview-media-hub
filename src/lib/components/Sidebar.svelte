<script lang="ts">
	import { contextMenu, linkMenu } from '#lib/components/ui/context-menu.svelte.js';
	// Wide-screen navigation for the signed-in areas: brand, a workspace switcher and the
	// workspace's own destinations. The switcher (only for people who can enter two or more
	// workspaces) is ONE row showing the current workspace; pressing it opens a small menu of
	// links over the nav (Esc, outside click, arrows and navigation close it).
	// Search, the person's menu and the sync state live in the top rail (TopRail). One navigation,
	// not two: the coordinator pages' views are tabs inside the page (ui/Tabs). See docs/DESIGN.md
	// "Frame" and "Top rail". The person's own utilities (`foot` items: help, details, settings)
	// and one progress card (side-card.ts) are pinned to the foot, under the scrolling links, with
	// the church-time wall clock (SidebarClock) in every workspace: DESIGN.md "Sidebar foot".
	import { navigating, page } from '$app/state';
	import Icon from './Icon.svelte';
	import Tooltip from './ui/Tooltip.svelte';
	import SidebarClock from './SidebarClock.svelte';
	import { navTour } from '#lib/tours/nav-keys.js';
	import { can } from '#lib/capabilities.js';
	import logo from '#lib/assets/media-team-logo-ondark.svg';
	import {
		NAV_SECTIONS,
		academyPlace,
		academyTabs,
		inWorship,
		workspaceCurrent,
		worshipCurrent,
		worshipItemsFor
	} from '#lib/team.js';
	import {
		adminGroupOf,
		adminGroupsFor,
		currentAdminPage,
		tabHrefs,
		type AdminFlags,
		type AdminGroup
	} from '#lib/admin-nav.js';
	import { isLeaderTeam } from '#lib/capabilities.js';
	import {
		frameSpace,
		hasHomeSpace,
		hasWorshipChoice,
		HUB_SETTINGS,
		hubGroups,
		hubSettingsHref,
		isHubPage,
		leadGroups,
		leadTeamFor,
		worshipLeadGroups
	} from '#lib/lead-nav.js';
	import { hubHome } from '#lib/hub-home.js';
	import {
		currentTeam,
		focusNav,
		OTHER_TEAMS,
		WORKSPACE_LABELS,
		workspaceLanding,
		workspaceTeams,
		type WorkspaceTeam
	} from '#lib/team-focus.js';
	import { GROUP_SEM, sem, semKeyForPath } from '#lib/semantics.js';
	import { sideCardHidden, type SideCard } from '#lib/side-card.js';
	import { frameValue } from '#lib/frame-stream.svelte.js';
	import StudioCredit from './StudioCredit.svelte';
	import { expand, slideMark } from '#lib/motion.js';
	import { preloadData, shownPath } from '#lib/nav-pending.js';
	import { notePage, preferFor } from '#lib/frame-space.svelte.js';
	import type { FocusGroup, FocusSection } from '#lib/team-focus.js';
	import type { NavItem } from '#lib/team.js';

	// The pressed item is current at once, while its page is still on its way (nav-pending.ts).
	const path = $derived(shownPath(page.url.pathname, navigating.to?.url.pathname));
	const roles = $derived(page.data.myRoles);
	const canTeam = $derived(can(roles, 'team.enter'));
	const youthOn = $derived(page.data.youthOn === true);
	const canAdmin = $derived(can(roles, 'admin.enter'));
	const canWorship = $derived(can(roles, 'worship.enter'));
	// Someone with only a worship role has no Sundays: every page outside the editors is the
	// Worship workspace. People with Sundays and a worship role switch between them.
	// Leaders lead from their own workspace (lead-nav.ts): a leader page that runs a team is drawn
	// in that team's frame with its Lead group; Hub settings, and everything for someone with no
	// workspace of their own, is the hub frame ('admin' here).
	// A page both workspaces reach (Chat, the Academy, All leader pages) keeps the workspace the
	// person is in (frame-space.svelte.ts): never its "home" team (2026-12-10).
	const prefer = $derived(preferFor(page.data));
	const space = $derived(frameSpace(roles, path, prefer));
	$effect(() => notePage(roles, page.url.pathname));
	const workspace = $derived<'team' | 'worship' | 'admin'>(space === 'hub' ? 'admin' : space);
	const homeSpace = $derived(hasHomeSpace(roles));
	// Unread "For you" items (team layout data; for-you.ts).
	// Streamed (frame-stream.svelte.ts): no number until it arrives.
	const forYou = $derived(Number(frameValue<number>(page.data, 'forYou') ?? 0));
	// Unread chat messages (team layout data, only while teamChat is on): a neutral count.
	const chatUnread = $derived(Number(frameValue<number>(page.data, 'chatUnread') ?? 0));

	// The workspaces this person can switch between (the switcher shows when there are two or more).
	// Team workspaces (team-focus.ts): AV Team and Creative. With both, the frame shows one team's
	// places at a time: the one this page belongs to, else the person's stored choice (`navTeam`).
	// On a leader page that belongs to one team (Plan Sundays is AV's, the Creative Today is
	// Creative's) the frame shows that team (leadTeamFor).
	const navData = $derived(page.data as { navTeam?: string | null; creativeSundays?: boolean });
	const teamSpaces = $derived(workspaceTeams(roles));
	const team = $derived.by<WorkspaceTeam | undefined>(() => {
		if (workspace === 'team' && path.startsWith('/admin')) {
			const t = leadTeamFor(roles, path, navData.navTeam);
			if (t && teamSpaces.includes(t)) return t;
		}
		return currentTeam(path, teamSpaces, navData.navTeam);
	});
	const flags = $derived((page.data as { adminFlags?: AdminFlags }).adminFlags);
	// The Lead group: the leader destinations that run the team this frame shows. The Worship
	// workspace has its own (the band desk first: worshipLeadGroups), for anyone who leads there.
	const lead = $derived(
		workspace === 'team'
			? leadGroups(roles, team && isLeaderTeam(team) ? team : undefined, flags)
			: workspace === 'worship'
				? worshipLeadGroups(roles, flags)
				: []
	);
	// The hub frame: Hub settings for leaders with a workspace; everything for someone with none.
	const groups = $derived(
		homeSpace
			? hubGroups(roles, flags)
			: adminGroupsFor(roles, {
					...(flags ?? {}),
					team: leadTeamFor(roles, path, navData.navTeam)
				})
	);
	// Things waiting on a leader (the rail's Needs you count): a quiet number on Needs you.
	const needsCount = $derived.by(() => {
		return Number(
			frameValue<{ today?: number }>(page.data, 'navCounts')?.today ??
				frameValue<{ needs?: number | null }>(page.data, 'rail')?.needs ??
				0
		);
	});
	const hubHref = $derived(canAdmin && homeSpace ? hubSettingsHref(roles, flags) : null);
	const currentGroup = $derived(adminGroupOf(path));
	const sections = $derived([
		{ id: 'run', label: 'Run the team', items: groups.filter((g) => g.section === 'run') },
		{
			id: 'manage',
			label: homeSpace ? HUB_SETTINGS : 'Manage',
			items: groups.filter((g) => g.section === 'manage')
		}
	]);
	// Hub settings has a way back to the workspace the person leads from.
	const back = $derived(
		workspace === 'admin' && homeSpace
			? canTeam && !(canWorship && prefer === 'worship')
				? { href: '/my', label: `Back to ${WORKSPACE_LABELS[team ?? 'av']}` }
				: { href: '/worship-team', label: 'Back to Worship' }
			: null
	);
	// A team workspace is switched with a small form (POST /my/nav/team, which stores the choice);
	// with one team and no Worship there is nothing to store, so it is a link. Someone with Sundays
	// and Worship stores that choice too (`worship`), so a shared page keeps the right frame.
	const worshipChoice = $derived(hasWorshipChoice(roles));
	interface Option {
		id: string;
		href: string;
		label: string;
		team?: WorkspaceTeam;
	}
	const options = $derived<Option[]>([
		...(teamSpaces.length > 1
			? teamSpaces.map((t) => ({
					id: `team:${t}`,
					href: workspaceLanding(t, roles),
					label: WORKSPACE_LABELS[t],
					team: t
				}))
			: canTeam
				? [
						{
							id: 'team',
							href: '/my',
							label: WORKSPACE_LABELS[teamSpaces[0] ?? 'av'],
							team: worshipChoice ? (teamSpaces[0] ?? 'av') : undefined
						}
					]
				: []),
		...(canWorship
			? [
					{
						id: 'worship',
						href: '/worship-team',
						label: 'Worship',
						team: worshipChoice ? ('worship' as const) : undefined
					}
				]
			: [])
	]);
	// The team and worship workspaces share one shape: Schedule, Academy, Team. Church staff
	// off the rota have only the guides.
	const worshipNow = $derived(workspace === 'worship');
	// Team focus (docs/TEAMS-PLAN.md): with the hub setting on, the team workspace keeps the person's
	// teams in the sidebar and puts the rest under "Other teams" at the foot. Off, or "Show
	// everything", it is today's list exactly (`focusNav`). Worship has its own, unfocused list.
	const focus = $derived(
		focusNav({
			roles,
			focusOn: page.data.focus?.on === true,
			showEverything: page.data.focus?.showEverything,
			youthOn,
			chatOn: (page.data as { chatOn?: boolean }).chatOn === true,
			creativeSundays: navData.creativeSundays ?? page.data.focus?.creativeSundays,
			team
		})
	);
	const allAreas = $derived.by<FocusSection[]>(() => {
		if (!worshipNow) return focus.sections;
		return NAV_SECTIONS.map((s) => ({
			id: s.id,
			label: s.label,
			items: worshipItemsFor(
				roles,
				(page.data as { chatOn?: boolean }).chatOn === true,
				(page.data as { bandOn?: boolean }).bandOn === true
			).filter((i) => i.section === s.id)
		})).filter((s) => s.items.length);
	});
	// `foot` items leave their area for the pinned foot; an area left empty is dropped.
	const areas = $derived(
		allAreas
			.map((s) => ({ ...s, items: s.items.filter((i) => !i.foot) }))
			.filter((s) => s.items.length)
	);
	const footItems = $derived(allAreas.flatMap((s) => s.items.filter((i) => i.foot)));
	// The leaders' links at the foot: Hub settings and the index of every leader page, or, in the
	// hub frame, just the index.
	const leadFoot = $derived(
		workspace === 'admin'
			? canAdmin
				? [{ href: '/admin/all', label: 'All pages', on: path === '/admin/all' }]
				: []
			: [
					...(hubHref ? [{ href: hubHref, label: HUB_SETTINGS, on: isHubPage(path) }] : []),
					...(lead.length
						? [{ href: '/admin/all', label: 'All leader pages', on: path === '/admin/all' }]
						: [])
				]
	);
	// The one card (team layout data `sideCard`), away from the page that already shows it.
	const card = $derived.by(() => {
		// Streamed: no card until it arrives (the foot keeps its place; DESIGN.md "Sidebar card").
		const c = frameValue<SideCard | null>(page.data, 'sideCard') ?? null;
		return c && !sideCardHidden(c, path) ? c : null;
	});
	const otherTeams = $derived(worshipNow ? [] : focus.other);
	const current = $derived(worshipNow ? worshipCurrent : workspaceCurrent);
	const entryFor = (href: string) => sem(semKeyForPath(href) ?? 'fallback');
	// A workspace in the switcher wears its team's tile, not its landing page's.
	const optionEntry = (o: Option) =>
		sem(
			o.id === 'worship'
				? 'workspace-worship'
				: (`workspace-${o.team ?? teamSpaces[0] ?? 'av'}` as const)
		);
	// The sidebar tree (DESIGN.md "Sidebar tree", 2026-12-10): every item whose page has tabs (a
	// leader destination, the Academy) wears an arrow that opens those same tabs as sub-rows. It is
	// a shortcut only: the page's own tab strip is always there and is the way in. Closed by
	// default; a person's choice is kept per person (nav_groups `tree:<id>`, never the browser)
	// and lasts across pages. While open, the lit tab's sub-row carries the mark, not its parent.
	const ACADEMY = '/my/learn';
	const inAcademy = $derived(
		areas.some((a) => a.items.some((i) => i.href === ACADEMY)) && current(path, ACADEMY)
	);
	type TreeRow = { href: string; label: string };
	// The Academy row IS the home, so its tree lists the other places only; on the home the row
	// itself stays lit (no sub-row holds the mark).
	const academyRows = $derived<TreeRow[]>(academyTabs(roles).filter((t) => t.href !== ACADEMY));
	const academyLit = $derived.by(() => {
		const tab = inAcademy ? academyPlace(path).tab : undefined;
		return academyRows.some((r) => r.href === tab) ? tab : undefined;
	});
	let treeHand = $state<Record<string, boolean>>({});
	const treeOpen = (id: string) => treeHand[id] ?? stored[`tree:${id}`] ?? false;
	function toggleTree(id: string) {
		const open = !treeOpen(id);
		treeHand = { ...treeHand, [id]: open };
		void fetch('/my/nav/group', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ group: `tree:${id}`, open })
		}).catch(() => {});
	}
	const groupRows = (g: AdminGroup): TreeRow[] =>
		g.tabs.map((t) => ({ href: t.href, label: t.label }));
	/** The lit tab of a leader destination, when the current page is one of its tabs. */
	const groupLit = (g: AdminGroup) => {
		if (!path.startsWith('/admin') || g.key !== currentGroup) return undefined;
		const href = currentAdminPage(path).href;
		return g.tabs.find((t) => tabHrefs(t).includes(href))?.href;
	};
	/** A parent row is lit unless its tree is open and a sub-row holds the mark. */
	const parentOn = (on: boolean, id: string, lit: string | undefined) =>
		on && !(treeOpen(id) && lit);
	const isOn = (href: string) =>
		href === ACADEMY && inAcademy ? parentOn(true, 'learn', academyLit) : current(path, href);

	// The Team area's headed groups fold and remember it per person (nav_groups, never the browser).
	// Folded by default except the group holding the current page, so every group's heading shows
	// at 1280 by 800 with the Academy open; a hand choice wins, except that
	// the group you are standing in is open until you leave it (a toggle lasts for this page only).
	const stored = $derived((page.data as { navGroups?: Record<string, boolean> }).navGroups ?? {});
	let hand = $state<Record<string, boolean>>({});
	$effect(() => {
		path; // a hand toggle on the group you stand in lasts for this page only
		hand = {};
	});
	const holdsCurrent = (g: FocusGroup) => g.items.some((i) => current(path, i.href));
	const groupOpen = (g: FocusGroup) => hand[g.id] ?? (holdsCurrent(g) || (stored[g.id] ?? false));
	const groupCount = (g: FocusGroup) =>
		g.items.some((i) => i.href === '/my/chat') ? chatUnread : 0;
	function toggleGroup(g: FocusGroup) {
		const open = !groupOpen(g);
		hand = { ...hand, [g.id]: open };
		void fetch('/my/nav/group', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ group: g.id, open })
		}).catch(() => {});
	}

	// Workspace menu.
	let menuOpen = $state(false);
	let wsBox = $state<HTMLElement>();
	let wsButton = $state<HTMLButtonElement>();
	let wsMenu = $state<HTMLElement>();
	const isOnOption = (o: Option) =>
		o.id === 'worship'
			? workspace === 'worship'
			: o.team
				? workspace === 'team' && (o.id === 'team' || o.team === team)
				: o.id === workspace;
	const currentOption = $derived(options.find(isOnOption) ?? options[0]);
	const menuLinks = () => Array.from(wsMenu?.querySelectorAll<HTMLElement>('.ws-opt') ?? []);
	function closeMenu(refocus = false) {
		menuOpen = false;
		if (refocus) wsButton?.focus();
	}
	function toggleMenu() {
		menuOpen = !menuOpen;
	}
	function onMenuKey(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			closeMenu(true);
		} else if (e.key === 'Tab') {
			menuOpen = false;
		} else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			const links = menuLinks();
			if (!links.length) return;
			const i = links.indexOf(document.activeElement as HTMLAnchorElement);
			const next =
				e.key === 'ArrowDown'
					? links[(i + 1) % links.length]
					: links[(i <= 0 ? links.length : i) - 1];
			next.focus();
		}
	}
	function onButtonKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			menuOpen = true;
			queueMicrotask(() => {
				const links = menuLinks();
				(e.key === 'ArrowDown' ? links[0] : links[links.length - 1])?.focus();
			});
		}
	}
	$effect(() => {
		path; // close on navigation
		menuOpen = false;
	});
	$effect(() => {
		if (!menuOpen) return;
		const away = (e: PointerEvent) => {
			if (wsBox && !wsBox.contains(e.target as Node)) menuOpen = false;
		};
		document.addEventListener('pointerdown', away);
		return () => document.removeEventListener('pointerdown', away);
	});

	// A fade at the edge with more links behind it, as Tabs does: a visible hint that it scrolls.
	let scroller = $state<HTMLElement>();
	let more = $state({ up: false, down: false });
	// The card only takes room the links do not need: it steps aside when they would scroll and
	// comes back once there is space for it again (its last height plus a margin, so it never
	// flickers between the two). The clock and the utilities always stay.
	let cardEl = $state<HTMLElement>();
	let cardRoom = $state(true);
	let cardHeight = 0;
	function fitCard() {
		if (!scroller) return;
		const kids = scroller.children;
		if (!kids.length) return;
		const content =
			kids[kids.length - 1].getBoundingClientRect().bottom - kids[0].getBoundingClientRect().top;
		const spare = scroller.clientHeight - content - 6;
		if (cardRoom && spare < 0 && cardEl) {
			cardHeight = cardEl.offsetHeight;
			cardRoom = false;
		} else if (!cardRoom && spare > cardHeight + 16) {
			cardRoom = true;
		}
	}
	function measure() {
		if (!scroller) return;
		const max = scroller.scrollHeight - scroller.clientHeight;
		more = { up: scroller.scrollTop > 2, down: scroller.scrollTop < max - 2 };
		fitCard();
	}
	$effect(() => {
		if (!scroller) return;
		const ro = new ResizeObserver(measure);
		ro.observe(scroller);
		return () => ro.disconnect();
	});
</script>

{#snippet row(item: NavItem)}
	{@const on = isOn(item.href)}
	{@const e = entryFor(item.href)}
	<li class:has-tree={item.href === ACADEMY && academyRows.length > 1}>
		<a
			href={item.href}
			class="link press"
			class:on
			aria-current={on ? 'page' : undefined}
			data-tour={navTour(item.href)}
			data-sveltekit-preload-data={preloadData(item.href)}
			use:contextMenu={() => linkMenu(item.label, item.href)}
		>
			{#if on}<span class="mark" aria-hidden="true"></span>{/if}<span class="ni" data-hue={e.hue}>
				<Icon name={e.icon} size={18} />
			</span>{item.label}{#if item.href === '/my/for-you' && forYou > 0}<span class="count">
					{forYou}<span class="visually-hidden"> new</span>
				</span>{:else if item.href === '/my/chat' && chatUnread > 0}<span class="count">
					{chatUnread}<span class="visually-hidden"> unread</span>
				</span>{/if}
		</a>
		{#if item.href === ACADEMY && academyRows.length > 1}
			{@render treeArrow('learn', item.label)}
			{@render treeRows('learn', item.label, academyRows, academyLit)}
		{/if}
	</li>
{/snippet}

{#snippet treeArrow(id: string, label: string)}
	{@const open = treeOpen(id)}
	<!-- The arrow's own corner of the row, out of the flow: Tooltip's wrapper is inline, and in the
	     flow it would add a blank line under the row. -->
	<span class="tree-at">
		<Tooltip text={open ? `Hide ${label} tabs` : `Show ${label} tabs`}>
			<button
				type="button"
				class="tree-btn"
				aria-expanded={open}
				aria-controls="tree-{id}"
				aria-label={open ? `Hide ${label} tabs` : `Show ${label} tabs`}
				onclick={() => toggleTree(id)}
			>
				<span class="tg-chev" class:open aria-hidden="true"><Icon name="chevron" size={14} /></span>
			</button>
		</Tooltip>
	</span>
{/snippet}

{#snippet treeRows(id: string, label: string, rows: TreeRow[], lit: string | undefined)}
	{#if treeOpen(id)}
		<ul id="tree-{id}" class="sub" aria-label={label} transition:expand>
			{#each rows as r (r.href)}
				{@const subOn = lit === r.href}
				<li>
					<a
						href={r.href}
						class="link sub-link press"
						class:on={subOn}
						aria-current={subOn ? 'page' : undefined}
						data-sveltekit-preload-data={preloadData(r.href)}
						use:contextMenu={() => linkMenu(r.label, r.href)}
					>
						{#if subOn}<span class="mark" aria-hidden="true"></span>{/if}{r.label}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

<aside
	class="side"
	use:slideMark={{ key: path, mark: '.mark', glide: !!navigating.to }}
	data-tour-chrome
>
	<a
		href={hubHome(roles, path, workspace === 'worship')}
		class="brand"
		aria-label="Crestview Media &amp; Worship, hub home"
		data-launch-target
	>
		<img src={logo} alt="Crestview Media &amp; Worship" width="200" height="48" />
	</a>

	{#if back}
		<!-- Hub settings has its own small frame and a way back (lead-nav.ts). -->
		<nav class="ws" aria-label="Back" data-tour="workspace-switch">
			<a href={back.href} class="ws-btn ws-back press">
				<span class="ws-chev back" aria-hidden="true"><Icon name="chevron" size={16} /></span>
				<span class="ws-name">{back.label}</span>
			</a>
		</nav>
	{:else if options.length > 1}
		<div class="ws" data-tour="workspace-switch" bind:this={wsBox}>
			<nav aria-label="Workspace">
				<button
					type="button"
					class="ws-btn"
					class:open={menuOpen}
					aria-expanded={menuOpen}
					aria-controls="ws-menu"
					bind:this={wsButton}
					onclick={toggleMenu}
					onkeydown={onButtonKey}
				>
					{#if currentOption}
						{@const e = optionEntry(currentOption)}
						<span class="ni" data-hue={e.hue}><Icon name={e.icon} size={18} /></span>
						<span class="ws-name">{currentOption.label}</span>
					{/if}
					<span class="ws-chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
				</button>
				<ul id="ws-menu" class="ws-menu" hidden={!menuOpen} bind:this={wsMenu}>
					{#each options as o (o.id)}
						{@const e = optionEntry(o)}
						{@const on = isOnOption(o)}
						<li>
							{#snippet inside()}
								<span class="ni" data-hue={e.hue}><Icon name={e.icon} size={18} /></span>
								<span class="ws-name">{o.label}</span>
								{#if on}
									<span class="ws-check" aria-hidden="true"><Icon name="check" size={16} /></span>
									<span class="visually-hidden">Current</span>
								{/if}
							{/snippet}
							{#if o.team}
								<form method="POST" action="/my/nav/team" class="ws-form">
									<input type="hidden" name="team" value={o.team} />
									{#if workspace === 'team' && path.startsWith('/admin')}
										<!-- On a Lead page: land on the other team's own Lead page. -->
										<input type="hidden" name="lead" value="1" />
									{/if}
									<button
										type="submit"
										class="ws-opt"
										class:on
										aria-current={on ? 'true' : undefined}
										onkeydown={onMenuKey}
									>
										{@render inside()}
									</button>
								</form>
							{:else}
								<a
									href={o.href}
									class="ws-opt press"
									class:on
									aria-current={on ? 'true' : undefined}
									onkeydown={onMenuKey}
								>
									{@render inside()}
								</a>
							{/if}
						</li>
					{/each}
				</ul>
			</nav>
		</div>
	{/if}

	<nav
		data-sveltekit-preload-code="viewport"
		aria-label={workspace === 'admin'
			? homeSpace
				? HUB_SETTINGS
				: 'Leaders'
			: workspace === 'worship'
				? 'Worship'
				: team
					? WORKSPACE_LABELS[team]
					: 'Team'}
		class="groups"
		class:fade-up={more.up}
		class:fade-down={more.down}
		bind:this={scroller}
		onscroll={measure}
	>
		{#if workspace === 'admin'}
			{#each sections as s (s.id)}
				{#if s.items.length}
					<div class="group" data-tour={s.id === 'run' ? 'admin-run' : 'admin-manage'}>
						<p class="group-label" id="g-{s.id}">{s.label}</p>
						<ul aria-labelledby="g-{s.id}">
							{#each s.items as g (g.key)}
								{@const lit = groupLit(g)}
								{@const rows = groupRows(g)}
								{@const on = parentOn(g.key === currentGroup, g.key, lit)}
								{@const e = sem(GROUP_SEM[g.key])}
								<li class:has-tree={rows.length > 1}>
									<a
										href={g.href}
										class="link press"
										class:on
										aria-current={on ? 'page' : undefined}
										data-tour={navTour(g.href)}
										use:contextMenu={() => linkMenu(g.label, g.href)}
									>
										{#if on}<span class="mark" aria-hidden="true"></span>{/if}<span
											class="ni"
											data-hue={e.hue}
										>
											<Icon name={e.icon} size={18} />
										</span>{g.label}
									</a>
									{#if rows.length > 1}
										{@render treeArrow(g.key, g.label)}
										{@render treeRows(g.key, g.label, rows, lit)}
									{/if}
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			{/each}
		{:else}
			{#if lead.length}
				<!-- Lead: the leader destinations for the team this frame shows, first, since a leader
				     comes to the hub for them most days (lead-nav.ts, DESIGN.md "Lead group"). -->
				<div class="group" data-tour="admin-run">
					<p class="group-label" id="g-lead">Lead</p>
					<ul aria-labelledby="g-lead">
						{#each lead as g (g.key)}
							{@const lit = groupLit(g)}
							{@const rows = groupRows(g)}
							{@const on = parentOn(
								path.startsWith('/admin') && g.key === currentGroup,
								g.key,
								lit
							)}
							{@const e = sem(GROUP_SEM[g.key])}
							<li class:has-tree={rows.length > 1}>
								<a
									href={g.href}
									class="link press"
									class:on
									aria-current={on ? 'page' : undefined}
									data-tour={navTour(g.href)}
									use:contextMenu={() => linkMenu(g.label, g.href)}
								>
									{#if on}<span class="mark" aria-hidden="true"></span>{/if}<span
										class="ni"
										data-hue={e.hue}
									>
										<Icon name={e.icon} size={18} />
									</span>{g.label}{#if g.key === 'today' && needsCount > 0}<span class="count">
											{needsCount}<span class="visually-hidden"> waiting</span>
										</span>{/if}
								</a>
								{#if rows.length > 1}
									{@render treeArrow(g.key, g.label)}
									{@render treeRows(g.key, g.label, rows, lit)}
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/if}
			{#each areas as s (s.id)}
				{#if s.items.length}
					<div class="group">
						<!-- The Team area's headed groups say what each row is, so its own label is spoken only. -->
						<p class={s.groups ? 'visually-hidden' : 'group-label'} id="g-{s.id}">{s.label}</p>
						<ul aria-labelledby="g-{s.id}">
							{#if s.groups}
								{#each s.groups as g (g.id)}
									{@const isOpen = groupOpen(g)}
									<li class="tg">
										<button
											type="button"
											class="tg-head"
											aria-expanded={isOpen}
											aria-controls="tg-{g.id}"
											onclick={() => toggleGroup(g)}
										>
											<span class="tg-name">
												{g.label}{#if !isOpen && groupCount(g) > 0}<span class="count">
														{groupCount(g)}<span class="visually-hidden"> new</span>
													</span>{/if}
											</span>
											<span class="tg-chev" class:open={isOpen} aria-hidden="true">
												<Icon name="chevron" size={14} />
											</span>
										</button>
										{#if isOpen}
											<ul id="tg-{g.id}" class="tg-list" transition:expand>
												{#each g.items as item (item.href)}{@render row(item)}{/each}
											</ul>
										{/if}
									</li>
								{/each}
								{#each s.items.filter((i) => !i.group) as item (item.href)}{@render row(
										item
									)}{/each}
							{:else}
								{#each s.items as item (item.href)}{@render row(item)}{/each}
							{/if}
						</ul>
					</div>
				{/if}
			{/each}
			{#if otherTeams.length}
				<!-- Pages this person may open that belong to none of their teams: never removed, only
				     folded. Open when the current page is one of them. -->
				<details class="group other" open={otherTeams.some((i) => current(path, i.href))}>
					<summary class="group-label other-sum">
						<span class="other-name">
							{OTHER_TEAMS}<span class="visually-hidden">,</span><span class="other-n">
								{otherTeams.length}
							</span>
						</span>
						<span class="other-chev" aria-hidden="true"><Icon name="chevron" size={14} /></span>
					</summary>
					<ul>
						{#each otherTeams as item (item.href)}
							{@const on = current(path, item.href)}
							{@const e = entryFor(item.href)}
							<li>
								<a
									href={item.href}
									data-sveltekit-preload-data={preloadData(item.href)}
									class="link press"
									class:on
									aria-current={on ? 'page' : undefined}
									data-tour={navTour(item.href)}
									use:contextMenu={() => linkMenu(item.label, item.href)}
								>
									{#if on}<span class="mark" aria-hidden="true"></span>{/if}<span
										class="ni"
										data-hue={e.hue}
									>
										<Icon name={e.icon} size={18} />
									</span>{item.label}
								</a>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		{/if}
	</nav>

	<div class="foot">
		<SidebarClock />
		{#if leadFoot.length}
			<!-- The leaders' index (docs/REFERENCE.md "Leaders' index"): every page behind the seven destinations. -->
			<nav aria-label="Leaders index" data-sveltekit-preload-code="viewport">
				<ul>
					{#each leadFoot as item (item.href)}
						{@const on = item.on}
						{@const e = entryFor(item.href)}
						<li>
							<a
								href={item.href}
								class="link press"
								class:on
								aria-current={on ? 'page' : undefined}
								data-tour={item.href === '/admin/all' ? 'nav-admin-all' : 'nav-hub-settings'}
								use:contextMenu={() => linkMenu(item.label, item.href)}
							>
								{#if on}<span class="mark" aria-hidden="true"></span>{/if}<span
									class="ni"
									data-hue={e.hue}
								>
									<Icon name={e.icon} size={18} />
								</span>{item.label}
							</a>
						</li>
					{/each}
				</ul>
			</nav>
		{/if}
		{#if workspace !== 'admin'}
			{#if card && cardRoom}
				{@const e = sem(card.kind === 'setup' ? 'get-set-up' : 'path')}
				<a href={card.href} class="card press" data-hue={e.hue} bind:this={cardEl}>
					<span class="c-head">
						<span class="ni"><Icon name={e.icon} size={18} /></span>
						<span class="c-title">
							{card.kind === 'setup' ? 'Get set up' : `${card.label} path`}
						</span>
						<span class="c-fig">{card.done} of {card.total}</span>
					</span>
					<span class="c-meta">
						{card.kind === 'setup' ? 'Your first steps in the hub' : `Next: ${card.title}`}
					</span>
					<span class="c-bar" aria-hidden="true">
						<span class="c-fill" style="--p: {card.done / card.total}"></span>
					</span>
				</a>
			{/if}
			{#if footItems.length}
				<nav aria-label="Help and settings" data-sveltekit-preload-code="viewport">
					<ul>
						{#each footItems as item (item.href)}
							{@const on = current(path, item.href)}
							{@const e = entryFor(item.href)}
							<li>
								<a
									href={item.href}
									class="link press"
									class:on
									aria-current={on ? 'page' : undefined}
									data-tour={navTour(item.href)}
									use:contextMenu={() => linkMenu(item.label, item.href)}
								>
									{#if on}<span class="mark" aria-hidden="true"></span>{/if}<span
										class="ni"
										data-hue={e.hue}
									>
										<Icon name={e.icon} size={18} />
									</span>{item.label}
								</a>
							</li>
						{/each}
					</ul>
				</nav>
			{/if}
		{/if}
		<div class="made"><StudioCredit tone="side" /></div>
	</div>
</aside>

<style>
	/* Workspace switcher: one row for the current workspace, a menu of links under it. */
	.ws {
		position: relative;
		z-index: 3;
		margin-top: calc(var(--s-2) * -1);
	}
	/* A team workspace option is a one-button form (it stores the choice); it lays out as a link. */
	.ws-form {
		display: contents;
	}
	.ws-btn,
	.ws-opt {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--side-ink-strong);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	.ws-btn {
		min-height: var(--side-row);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--side-line);
	}
	.ws-btn:hover,
	.ws-btn.open,
	.ws-opt:hover {
		background: var(--side-hover);
	}
	.ws-opt {
		min-height: var(--btn-h);
		color: var(--side-ink);
	}
	.ws-opt:hover,
	.ws-opt.on {
		color: var(--side-ink-strong);
	}
	.ws-opt.on {
		background: var(--side-on);
		font-weight: var(--w-bold);
	}
	.ws-name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.ws-chev,
	.ws-check {
		flex: none;
		display: grid;
		place-items: center;
	}
	.ws-chev {
		color: var(--side-label);
		transform: rotate(90deg);
		transition: transform var(--dur-1) var(--press);
	}
	.ws-btn.open .ws-chev {
		transform: rotate(-90deg);
	}
	/* Hub settings' way back: the chevron points back, and it is a plain link. */
	.ws-chev.back {
		transform: rotate(180deg);
	}
	.ws-back {
		text-decoration: none;
	}
	.ws-menu {
		position: absolute;
		top: calc(100% + var(--s-1));
		left: 0;
		right: 0;
		padding: var(--s-1);
		border-radius: var(--r-sm);
		background: var(--chrome);
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			0 0 0 1px var(--side-line),
			0 16px 32px -8px rgba(2, 16, 40, 0.55);
		animation: ws-in var(--dur-1) var(--press);
	}
	.ws-menu[hidden] {
		display: none;
	}
	@keyframes ws-in {
		from {
			opacity: 0;
			transform: translateY(-4px);
		}
	}
	@media (pointer: coarse) {
		.ws-btn,
		.ws-opt {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.ws-menu {
			animation-name: ws-fade;
		}
		.ws-chev {
			transition: none;
		}
		@keyframes ws-fade {
			from {
				opacity: 0;
			}
		}
	}
	.ws-btn:focus-visible,
	.ws-opt:focus-visible {
		outline: 3px solid var(--side-focus);
		outline-offset: -3px;
	}
	/* The destination's icon on a tile of its own hue, bright enough for the navy. */
	.ni {
		flex: none;
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		margin-left: calc(var(--s-1) * -1);
		border-radius: var(--r-xs);
		background: color-mix(in srgb, var(--huenav) 18%, transparent);
		color: var(--huenav);
	}
	.link.on .ni {
		background: color-mix(in srgb, var(--huenav) 30%, transparent);
	}
	/* Unread "For you" items: a number in a pill at the row's end (never colour alone). */
	.count {
		margin-left: auto;
		min-width: 24px;
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--side-count);
		color: var(--side-count-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: 22px; /* raw-ok: line box equals the 22px count badge height */
		text-align: center;
	}
	.side {
		position: sticky;
		top: 0;
		height: 100dvh;
		background: var(--chrome);
		color: var(--side-ink-strong);
		display: flex;
		flex-direction: column;
		padding: var(--s-5) var(--s-3) var(--s-4);
		gap: clamp(var(--s-3), 3vh, var(--s-8));
		view-transition-name: sidebar;
	}
	.brand {
		display: flex;
		flex-direction: column;
		gap: var(--s-1h);
		padding: var(--s-1) var(--s-3);
		color: var(--side-ink-strong);
		text-decoration: none;
	}
	.brand img {
		display: block;
		width: 100%;
		max-width: 196px;
		height: auto;
	}
	/* The links take the spare height and scroll if the window is short. */
	.groups {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		scrollbar-width: thin;
		scrollbar-color: var(--side-line) transparent;
		display: flex;
		flex-direction: column;
		gap: clamp(var(--s-2), 2.6vh, var(--s-6));
		margin: 0 calc(var(--s-3) * -1);
		padding: var(--s-1) var(--s-3);
	}
	.groups.fade-down {
		mask-image: linear-gradient(to bottom, #000 calc(100% - 40px), transparent);
	}
	.groups.fade-up {
		mask-image: linear-gradient(to top, #000 calc(100% - 40px), transparent);
	}
	.groups.fade-up.fade-down {
		mask-image: linear-gradient(
			to bottom,
			transparent,
			#000 40px,
			#000 calc(100% - 40px),
			transparent
		);
	}
	.group-label {
		padding: 0 var(--s-3) var(--s-1h);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--side-label);
	}
	/* "Other teams": a quiet fold under the three areas, closed until asked for. */
	/* A headed group inside Team: a quiet fold, same label look as an area but one step down. */
	.tg {
		list-style: none;
	}
	.tg + .tg {
		margin-top: var(--s-h);
	}
	.tg-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		min-height: calc(var(--side-row) - var(--s-2));
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--side-label);
		font: inherit;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.tg-head:hover {
		color: var(--side-ink-strong);
	}
	.tg-head:focus-visible {
		outline: 2px solid var(--side-ink-strong);
		outline-offset: -2px;
	}
	.tg-name {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.tg-chev {
		display: grid;
		transition: transform var(--dur-1) var(--press);
	}
	.tg-chev.open {
		transform: rotate(90deg);
	}
	.tg-list {
		margin: 0;
		padding: 0;
	}
	@media (pointer: coarse) {
		.tg-head {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tg-chev {
			transition: none;
		}
	}
	.other-sum {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: var(--side-row);
		padding-bottom: 0;
		cursor: pointer;
		list-style: none;
		border-radius: var(--r-sm);
	}
	.other-sum::-webkit-details-marker {
		display: none;
	}
	.other-sum:hover {
		color: var(--side-ink-strong);
	}
	.other-sum:focus-visible {
		outline: 2px solid var(--side-ink-strong);
		outline-offset: -2px;
	}
	.other-n {
		margin-left: var(--s-2);
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--side-hover);
		color: var(--side-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.other-chev {
		display: grid;
		transition: transform var(--dur-1) var(--press);
	}
	.other[open] .other-chev {
		transform: rotate(90deg);
	}
	@media (prefers-reduced-motion: reduce) {
		.other-chev {
			transition: none;
		}
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
	}
	.link {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--side-row);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		color: var(--side-ink);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		text-decoration: none;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	.link:hover {
		background: var(--side-hover);
		color: var(--side-ink-strong);
	}
	.link.on {
		color: var(--side-ink-strong);
		font-weight: var(--w-bold);
	}
	/* The sidebar tree: an item with tabs keeps room at its end for the arrow, which sits over
	   the row (its own button, so the row's link still opens the page). */
	.has-tree {
		position: relative;
	}
	.has-tree > .link {
		padding-right: calc(var(--s-3) + var(--icon-btn));
	}
	.tree-at {
		position: absolute;
		top: calc((var(--side-row) - var(--icon-btn)) / 2);
		right: var(--s-1);
		display: flex;
	}
	.tree-btn {
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--side-label);
		cursor: pointer;
	}
	.tree-btn:hover {
		background: var(--side-hover);
		color: var(--side-ink-strong);
	}
	.tree-btn:focus-visible {
		outline: 2px solid var(--side-ink-strong);
		outline-offset: -2px;
	}
	/* The tabs of an opened item: a hairline from the centre of the item's icon tile, text lined up
	   with the item's label (12px pad, 28px tile pulled 4px left, 12px gap: 47px in), rows a step
	   shorter than the items and packed tight, no icon tiles (one level down, not a fourth area). */
	.sub {
		gap: 0;
		margin: 0 0 var(--s-1) calc(var(--s-3) + 0.625rem); /* raw-ok: the centre of the 1.75rem tile pulled 0.25rem left */
		padding-left: var(--s-3);
		border-left: 1px solid var(--side-line);
	}
	.sub-link {
		min-height: calc(var(--side-row) - var(--s-2));
		padding-left: var(--s-3);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
	}
	@media (pointer: coarse) {
		.sub-link {
			min-height: var(--tap);
		}
	}
	/* The active marker: a lighter fill with a short sky bar at the left edge (shape, not
	   only colour). It is one named element, so it glides to the new item on page change. */
	.mark {
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: var(--side-on);
		view-transition-name: side-indicator;
		pointer-events: none;
	}
	.mark::before {
		content: '';
		position: absolute;
		left: 0;
		top: var(--s-3);
		bottom: var(--s-3);
		width: 4px;
		border-radius: 0 var(--r-hair) var(--r-hair) 0;
		background: var(--side-mark);
	}
	a:focus-visible {
		outline: 3px solid var(--side-focus);
		outline-offset: 3px;
	}
	.link:focus-visible {
		outline-offset: -3px;
	}
	/* The pinned foot: the person's own utilities and one card, under a hairline, never
	   scrolling away. The links above take the spare height and scroll instead. */
	.foot {
		flex: none;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding-top: var(--s-3);
		border-top: 1px solid var(--side-line);
	}
	/* One progress card: own numbers, a word and a figure beside the bar, never red. */
	.card {
		display: flex;
		flex-direction: column;
		gap: var(--s-1h);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--side-line);
		color: var(--side-ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.card:hover {
		background: var(--side-hover);
	}
	.card:focus-visible {
		outline-offset: -3px;
	}
	.c-head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.c-title {
		flex: 1;
		min-width: 0;
		color: var(--side-ink-strong);
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.c-fig {
		flex: none;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
		color: var(--side-ink);
	}
	.c-meta {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.c-bar {
		display: block;
		height: 6px;
		border-radius: var(--r-pill);
		background: var(--side-line);
		overflow: hidden;
	}
	.c-fill {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--huenav);
		transform: scaleX(var(--p));
		transform-origin: left;
		transition: transform var(--dur-3) var(--press);
	}
	@media (prefers-reduced-motion: reduce) {
		.c-fill {
			transition: none;
		}
	}
	/* Very short windows: the links keep the room, the card steps aside (also before scripts run;
	   with scripts, fitCard decides at any height). */
	@media (max-height: 760px) {
		.card {
			display: none;
		}
	}
	/* The maker's credit, in line with the clock; it steps aside on a short window. */
	.made {
		padding: 0 var(--s-3);
	}
	/* A 768px laptop: the foot closes up so the links above still fit without scrolling. */
	@media (max-height: 860px) {
		.made {
			display: none;
		}
		.foot {
			gap: var(--s-2);
			padding-top: var(--s-2);
		}
	}
	/* Short windows (a 900px laptop): tighter rows, 36px rows, so nothing scrolls. */
	@media (max-height: 960px) {
		.side {
			padding-top: var(--s-4);
			gap: var(--s-3);
		}
		.link {
			min-height: var(--side-row);
		}
		.groups {
			gap: var(--s-2);
		}
		.sub-link {
			min-height: calc(var(--side-row) - var(--s-2));
		}
		.tg + .tg {
			margin-top: 0;
		}
		.group-label {
			padding-bottom: var(--s-h);
		}
		.brand img {
			max-width: 168px;
		}
	}
</style>
