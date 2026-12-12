<script lang="ts">
	// Phone tab bar of the signed-in areas: three places and "More". In the team workspace My
	// Sundays, This Sunday, Checklist; in the coordinator workspace Overview, Sundays, People.
	// "More" opens a sheet: the other workspace first, then the rest in their areas (each row a
	// name and one line on what it is for), Help, Appearance and Sign out last. The public pages
	// have the Dock instead. See docs/DESIGN.md "Frame" and "Phone kit", "The More sheet".
	// It measures itself into `--tabbar-h` (without the safe area), which every fixed thing at
	// the bottom of a phone stands on (`--above-bar`, app.css).
	import { navigating, page } from '$app/state';
	import {
		NAV_GROUPS,
		NAV_SECTIONS,
		inWorship,
		navBlurb,
		type NavItem,
		workspaceCurrent,
		worshipBar,
		worshipCurrent,
		worshipItemsFor
	} from '#lib/team.js';
	import { adminGroupOf, adminGroupsFor, type AdminFlags } from '#lib/admin-nav.js';
	import { isLeaderTeam } from '#lib/capabilities.js';
	import {
		frameSpace,
		hasHomeSpace,
		HUB_SETTINGS,
		hubGroups,
		hubSettingsHref,
		inLead,
		isHubPage,
		leadGroups,
		leadTeamFor,
		worshipLeadGroups
	} from '#lib/lead-nav.js';
	import { device } from '#lib/install.svelte.js';
	import { preferFor } from '#lib/frame-space.svelte.js';
	import {
		currentTeam,
		focusNav,
		OTHER_TEAMS,
		WORKSPACE_LABELS,
		workspaceTeams,
		type WorkspaceTeam
	} from '#lib/team-focus.js';
	import Icon from './Icon.svelte';
	import { navTour } from '#lib/tours/nav-keys.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import { sem, semKeyForPath } from '#lib/semantics.js';
	import { slideMark } from '#lib/motion.js';
	import { preloadData, shownPath } from '#lib/nav-pending.js';
	import Sheet from './ui/Sheet.svelte';
	import ActingSwitch from './ActingSwitch.svelte';
	import StudioCredit from './StudioCredit.svelte';
	import Field from './ui/Field.svelte';
	import { openFeedback } from './feedback/feedback-state.svelte.js';
	import ThemeChoice from './ThemeChoice.svelte';
	import TextSizeChoice from './TextSizeChoice.svelte';
	import { can } from '#lib/capabilities.js';
	import { frameValue, railNow } from '#lib/frame-stream.svelte.js';
	import { cantHref, needsLabel, railPlan, railWorkspace } from '#lib/top-rail.js';

	type IconName =
		| 'home'
		| 'calendar'
		| 'team'
		| 'list'
		| 'book'
		| 'route'
		| 'mail'
		| 'user'
		| 'jobs'
		| 'chart'
		| 'wrench'
		| 'layers'
		| 'megaphone'
		| 'chat'
		| 'plus'
		| 'slides'
		| 'clock'
		| 'live'
		| 'camera'
		| 'mic'
		| 'inbox';
	interface Item {
		href: string;
		label: string;
		icon: IconName;
		on: boolean;
		/** Team and worship only: the bar's shorter label, whether it sits there, its area. */
		short?: string;
		bar?: boolean;
		section?: string;
		/** The Team area's headed group (`NAV_GROUPS`). */
		group?: string;
		/** One line on what the place is for (the More sheet only). */
		blurb?: string;
		/** A leaders destination's key ("today"), for its count. */
		key?: string;
	}

	let {
		counts
	}: {
		/**
		 * Quiet counts on bar items. `today`: things waiting on a leader, on the Today item.
		 * Left out, it is read from layout data `navCounts`.
		 */
		counts?: { today?: number };
	} = $props();

	const roles = $derived(page.data.myRoles);
	const canTeam = $derived(can(roles, 'team.enter'));
	const canAdmin = $derived(can(roles, 'admin.enter'));
	const youthOn = $derived(page.data.youthOn === true);
	// The pressed item is current at once, while its page is still on its way (nav-pending.ts).
	const path = $derived(
		shownPath(page.url.pathname, navigating.to?.url.pathname).replace(/\/+$/, '') || '/'
	);
	// Leaders lead from their own workspace (lead-nav.ts): only Hub settings, and everything for
	// someone with no workspace of their own, is the hub frame (`admin` here).
	// A page both workspaces reach keeps the workspace the person is in (frame-space.svelte.ts).
	const prefer = $derived(preferFor(page.data));
	const space = $derived(frameSpace(roles, path, prefer));
	const admin = $derived(space === 'hub');
	const homeSpace = $derived(hasHomeSpace(roles));
	const flags = $derived((page.data as { adminFlags?: AdminFlags }).adminFlags);

	// The hub frame: the destinations this person may open, three in the bar.
	const groupNow = $derived(adminGroupOf(path));
	const navTeamStored = $derived((page.data as { navTeam?: string | null }).navTeam);
	const groups = $derived<Item[]>(
		(homeSpace
			? hubGroups(roles, flags)
			: adminGroupsFor(roles, { ...(flags ?? {}), team: leadTeamFor(roles, path, navTeamStored) })
		).map((g) => ({
			href: g.href,
			label: g.label,
			icon: g.icon as IconName,
			on: admin && g.key === groupNow,
			key: g.key,
			blurb: g.blurb
		}))
	);
	// Church staff (and editors) off the rota have no Sundays: they get ONE phone bar everywhere,
	// the leaders' destinations they may open (Today, Schedule, Insights...), on the guides and
	// welcome pages as well as on /admin/staff; the guides sit in More (M22, DESIGN.md "Frame").
	const staffOnly = $derived(canAdmin && !canTeam && !can(roles, 'worship.enter'));
	// Team workspace. With the hub setting
	// teamFocus on (docs/TEAMS-PLAN.md) the three places and More come from the person's teams, and
	// what is not theirs sits under "Other teams"; off, or "Show everything", it is today's bar.
	// Team workspaces (team-focus.ts): AV Team and Creative. With both, the frame shows one team's
	// places at a time: the one this page belongs to, else the person's stored choice (`navTeam`).
	const navData = $derived(page.data as { navTeam?: string | null; creativeSundays?: boolean });
	const teamSpaces = $derived(workspaceTeams(roles));
	const team = $derived.by<WorkspaceTeam | undefined>(() => {
		if (space === 'team' && path.startsWith('/admin')) {
			const t = leadTeamFor(roles, path, navData.navTeam);
			if (t && teamSpaces.includes(t)) return t;
		}
		return currentTeam(path, teamSpaces, navData.navTeam);
	});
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
	const lit = (items: readonly NavItem[]): Item[] =>
		items.map((i) => ({ ...i, blurb: navBlurb(i), on: workspaceCurrent(path, i.href) }));
	const mine = $derived<Item[]>(lit(focus.bar));

	// Worship workspace: Overview, Band and the Academy in the bar (`worshipBar`), the rest in More.
	// Someone with only a worship role has no Sundays, so every page outside the editors is this one.
	const canWorship = $derived(can(roles, 'worship.enter'));
	const worship = $derived(space === 'worship');
	// The Lead group (lead-nav.ts): the leader destinations for the team this frame shows. On a
	// phone it is one more place in the bar, "Lead", and its rows head the More sheet.
	const leading = $derived<Item[]>(
		(space === 'team'
			? leadGroups(roles, team && isLeaderTeam(team) ? team : undefined, flags)
			: space === 'worship'
				? worshipLeadGroups(roles, flags)
				: []
		).map((g) => ({
			href: g.href,
			label: g.label,
			icon: g.icon as IconName,
			on: inLead(path) && g.key === groupNow,
			key: g.key,
			blurb: g.blurb
		}))
	);
	const hubHref = $derived(
		can(roles, 'admin.enter') && homeSpace ? hubSettingsHref(roles, flags) : null
	);
	const hubRows = $derived<Item[]>([
		...(hubHref
			? [
					{
						href: hubHref,
						label: HUB_SETTINGS,
						icon: 'wrench' as const,
						on: isHubPage(path),
						blurb: 'Content and Setup for the whole hub'
					}
				]
			: []),
		...(leading.length
			? [
					{
						href: '/admin/all',
						label: 'All leader pages',
						icon: 'list' as const,
						on: path === '/admin/all',
						blurb: 'Every page you can open, by destination'
					}
				]
			: [])
	]);
	const otherTeams = $derived<Item[]>(admin || worship ? [] : lit(focus.other));
	// Rows at the top of More that belong to a second team: drawn without an area heading.
	const lead = $derived(canTeam && !admin && !worship ? focus.lead : 0);
	const worshipItems = $derived<Item[]>(
		worshipItemsFor(
			roles,
			(page.data as { chatOn?: boolean }).chatOn === true,
			(page.data as { bandOn?: boolean }).bandOn === true
		).map((i) => ({
			...i,
			blurb: navBlurb(i),
			on: worshipCurrent(path, i.href)
		}))
	);
	// A leader's bar has one more place, Lead (its Needs you count on it), before More.
	const leadTab = $derived<Item[]>(
		leading.length
			? [
					{
						href: leading[0].href,
						label: 'Lead',
						icon: 'jobs',
						on: inLead(path),
						// The Needs you count rides on Lead only where Needs you leads it (AV's queue).
						key: leading[0].key
					}
				]
			: []
	);
	const bar = $derived<Item[]>(
		admin || staffOnly
			? groups.slice(0, 3)
			: [...(worship ? worshipBar(worshipItems) : mine), ...leadTab]
	);
	const rest = $derived<Item[]>(
		staffOnly
			? [...groups.slice(3), ...lit(focus.bar), ...lit(focus.more)]
			: admin
				? groups.slice(3)
				: worship
					? worshipItems.filter((i) => !worshipBar(worshipItems).includes(i))
					: lit(focus.more)
	);
	// The Team area's headed groups (Talk, Work, Kit, People) in the More sheet, as in the sidebar:
	// the rows after the lead rows, in area then group order, a small heading where the group changes.
	const rankOf = (i: Item) => {
		const k = NAV_GROUPS.findIndex((g) => g.id === i.group);
		return k < 0 ? NAV_GROUPS.length : k;
	};
	const areaRank = (i: Item) => {
		const k = NAV_SECTIONS.findIndex((s) => s.id === i.section);
		return k < 0 ? NAV_SECTIONS.length : k;
	};
	// "Something's wrong?" is the first row of the sheet (flow audit 2026-12-11): the one row a
	// stressed person reaches for there, so it never waits under a scroll in the You group.
	const helpRow = $derived<Item | null>(
		admin || worship ? null : (rest.find((i) => i.href === '/my/help') ?? null)
	);
	const grouped = $derived.by<Item[]>(() => {
		if (admin || worship || staffOnly || !canTeam) return rest.filter((i) => i !== helpRow);
		const head = rest.slice(0, lead).filter((i) => i !== helpRow);
		const tail = rest
			.slice(lead)
			.filter((i) => i !== helpRow)
			.map((it, n) => ({ it, n }))
			.sort((a, b) => areaRank(a.it) - areaRank(b.it) || rankOf(a.it) - rankOf(b.it) || a.n - b.n)
			.map((x) => x.it);
		return [...head, ...tail];
	});
	const groupName = (id: string | undefined) => NAV_GROUPS.find((g) => g.id === id)?.label;
	const allPages = $derived<Item>({
		href: '/admin/all',
		label: 'All leader pages',
		icon: 'list',
		on: path === '/admin/all',
		blurb: 'Every page you can open, by destination'
	});
	// A search field tops the sheet once it lists 12 or more places (DESIGN.md "Phone More sheet").
	let q = $state('');
	const SEARCH_AT = 12;
	const total = $derived(rest.length + otherTeams.length + leading.length);
	const needle = $derived(total >= SEARCH_AT ? q.trim().toLowerCase() : '');
	const hit = (i: Item) => !needle || `${i.label} ${i.blurb ?? ''}`.toLowerCase().includes(needle);
	const shownRest = $derived(needle ? grouped.filter(hit) : grouped);
	const shownOther = $derived(needle ? otherTeams.filter(hit) : otherTeams);
	const shownLead = $derived(
		needle ? [...leading, ...hubRows].filter(hit) : [...leading, ...hubRows]
	);
	// The other workspaces this person can open, first in More (people who switch do it often).
	// The editors' workspace
	// opens at its first page: a worship leader has no rota overview.
	// A team workspace (AV Team, Creative) is switched with a form POST, which stores the choice.
	const teamSwitch = (t: WorkspaceTeam) => ({
		href: `team:${t}`,
		label: `Switch to ${WORKSPACE_LABELS[t]}`,
		icon: sem(`workspace-${t}` as const).icon as IconName,
		team: t
	});
	const switches = $derived<
		{ href: string; label: string; icon: IconName; team?: WorkspaceTeam }[]
	>([
		...(teamSpaces.length > 1
			? teamSpaces.filter((t) => admin || worship || t !== team).map(teamSwitch)
			: canTeam && (admin || worship)
				? [
						{
							href: '/my',
							label: `Switch to ${WORKSPACE_LABELS[teamSpaces[0] ?? 'av']}`,
							icon: sem(`workspace-${teamSpaces[0] ?? 'av'}` as const).icon as IconName,
							// Someone with Sundays and Worship stores the choice (lead-nav.ts).
							team: canWorship ? (teamSpaces[0] ?? 'av') : undefined
						}
					]
				: []),
		...(canWorship && !worship
			? [
					{
						href: '/worship-team',
						label: 'Switch to Worship',
						icon: sem('workspace-worship').icon as IconName,
						team: canTeam ? ('worship' as const) : undefined
					}
				]
			: [])
	]);
	// "More" names the area over its rows (Schedule, Team); the coordinator rows have none.
	const areaName = (id: string | undefined) => NAV_SECTIONS.find((s) => s.id === id)?.label;
	const moreOn = $derived(!bar.some((b) => b.on));

	// Unread 'For you' items (team layout data, streamed: frame-stream.svelte.ts): on the More
	// button and the For you row. No number until it arrives.
	const forYou = $derived(!admin ? Number(frameValue<number>(page.data, 'forYou') ?? 0) : 0);
	// Unread chat messages (team layout data `chatUnread`, only while teamChat is on): neutral.
	const chatUnread = $derived(
		!admin ? Number(frameValue<number>(page.data, 'chatUnread') ?? 0) : 0
	);
	// What waits behind More, counted only where its row really is inside the sheet: For you is the
	// bell in the team frame (shelved from the menu), so its count no longer rides on More there.
	const inMore = (href: string) =>
		!bar.some((b) => b.href === href) &&
		(rest.some((r) => r.href === href) || otherTeams.some((r) => r.href === href));
	const moreChat = $derived(inMore('/my/chat') ? chatUnread : 0);
	const moreForYou = $derived(inMore('/my/for-you') ? forYou : 0);
	const moreDot = $derived(moreChat > 0 || moreForYou > 0);
	// The badge names what is waiting (flow audit 2026-12-11): "Chat 10" for unread chat, the
	// commonest thing behind More; a plain dot for For you items. Read out in words either way.
	const moreSays = $derived(
		[
			moreChat > 0 ? `${moreChat} unread in Chat` : '',
			moreForYou > 0 ? `${moreForYou} new for you` : ''
		]
			.filter(Boolean)
			.join(', ')
	);
	// Things waiting on a leader: a quiet number on the Today item, never red.
	const today = $derived(
		admin || leading.length
			? Math.max(
					0,
					Number(
						counts?.today ??
							frameValue<{ today?: number }>(page.data, 'navCounts')?.today ??
							frameValue<{ needs?: number | null }>(page.data, 'rail')?.needs ??
							0
					)
				)
			: 0
	);
	const countOf = (item: Item) =>
		item.href === '/my/for-you'
			? forYou
			: item.href === '/my/chat'
				? chatUnread
				: item.key === 'today'
					? today
					: 0;

	// The rail's quick action sits in the header from 700px; below that it is the first row here.
	const rail = $derived(railNow(page.data));
	const quick = $derived(
		rail ? railPlan(roles, railWorkspace(roles, path, prefer), rail).quick : null
	);

	// Icon and hue from the one map; the nav lists keep their own icon as the fallback.
	const look = (href: string, icon: IconName) => {
		const key = semKeyForPath(href);
		return key ? sem(key) : { icon, hue: 'slate' as const };
	};

	// "Install the app": only while this browser offers it and the hub is not installed.
	const canInstall = $derived(device.ready && device.install === 'prompt');

	// The bar's real height, without the safe area under it: 0 when it is not drawn (from 1024px).
	let nav = $state<HTMLElement>();
	$effect(() => {
		const el = nav;
		if (!el) return;
		const root = document.documentElement;
		const fit = () => {
			const h = el.offsetHeight;
			// The bar's bottom padding is the safe area (never under 2px).
			const pad = parseFloat(getComputedStyle(el).paddingBottom) || 0;
			root.style.setProperty('--tabbar-h', h ? `${Math.round(h - (pad > 2 ? pad : 0))}px` : '0px');
		};
		const ro = new ResizeObserver(fit);
		ro.observe(el);
		fit();
		return () => {
			ro.disconnect();
			root.style.removeProperty('--tabbar-h');
		};
	});

	let more = $state(false);
	// A link in the sheet navigates inside the app, so close it then.
	$effect(() => {
		void path;
		more = false;
	});
</script>

<nav
	aria-label={admin ? (homeSpace ? HUB_SETTINGS : 'Leaders') : worship ? 'Worship' : 'Team'}
	data-sveltekit-preload-code="viewport"
	class="bar"
	bind:this={nav}
	use:slideMark={{ key: path, mark: '.pill', glide: !!navigating.to }}
>
	<div class="inner" data-tour={admin ? 'admin-run' : undefined}>
		{#each bar as item (item.href)}
			{@const e = look(item.href, item.icon)}
			<a
				href={item.href}
				class="tap item"
				class:on={item.on}
				aria-current={item.on ? 'page' : undefined}
				data-tour={navTour(item.href)}
				data-sveltekit-preload-data={preloadData(item.href)}
			>
				<span class="icon" data-hue={e.hue}>
					{#if item.on}<span class="pill" aria-hidden="true"></span>{/if}
					<Icon name={e.icon} />
					{#if item.key === 'today' && today > 0}
						<span class="num" aria-hidden="true">{today > 99 ? '99+' : today}</span>
					{:else if countOf(item) > 0}<span class="dot" aria-hidden="true"></span>{/if}
				</span>
				<span class="lbl">
					{item.short ?? item.label}{#if countOf(item) > 0}<span class="visually-hidden">
							, {countOf(item)}
							{item.key === 'today' ? 'waiting' : 'new'}
						</span>{/if}
				</span>
			</a>
		{/each}
		<button
			type="button"
			class="tap item more"
			class:on={moreOn}
			aria-haspopup="dialog"
			data-tour="nav-more"
			onclick={() => (more = true)}
		>
			<span class="icon">
				{#if moreOn}<span class="pill" aria-hidden="true"></span>{/if}
				<Icon name="menu" />
				{#if moreDot && !rest.some((r) => r.on) && !otherTeams.some((r) => r.on)}
					{#if moreChat > 0}<span class="num word" aria-hidden="true">
							Chat {moreChat > 99 ? '99+' : moreChat}
						</span>{:else}<span class="dot" aria-hidden="true"></span>{/if}
				{/if}
			</span>
			<span class="lbl">
				More{#if moreDot}<span class="visually-hidden">, {moreSays}</span>{/if}
			</span>
		</button>
	</div>
</nav>

{#snippet navRow(item: Item)}
	{@const e = look(item.href, item.icon)}
	<li>
		<a
			href={item.href}
			class="row"
			aria-current={item.on ? 'page' : undefined}
			data-sveltekit-preload-data={preloadData(item.href)}
		>
			<span class="hi" data-hue={e.hue}><Icon name={e.icon} size={20} /></span>
			<span class="txt">
				<span class="name">{item.label}</span>
				{#if item.blurb}<span class="blurb">{item.blurb}</span>{/if}
			</span>
			{#if countOf(item) > 0}
				<span class="count">
					{countOf(item)}<span class="visually-hidden">
						{item.key === 'today' ? ' waiting' : ' new'}
					</span>
				</span>
			{/if}
			<span class="chev" aria-hidden="true"><Icon name="chevron" size={18} /></span>
		</a>
	</li>
{/snippet}

<Sheet bind:open={more} title="More">
	{#if total >= SEARCH_AT}
		<div class="more-find">
			<Field
				label="Find a place"
				id="more-find"
				type="search"
				icon="search"
				hideLabel
				bind:value={q}
				maxlength={60}
				autocomplete="off"
				enterkeyhint="search"
			/>
			<p class="visually-hidden" role="status">
				{#if needle}{shownRest.length + shownOther.length} places{/if}
			</p>
		</div>
	{/if}
	{#if page.data.linkedChildren?.length}
		<ActingSwitch
			children={page.data.linkedChildren}
			acting={page.data.acting ?? null}
			waiting={page.data.linkedWaiting ?? []}
			guardianOnly={page.data.guardianOnly}
		/>
	{/if}
	<ul class="more-list">
		{#if helpRow && hit(helpRow)}{@render navRow(helpRow)}{/if}
		{#if quick === 'cant' && rail?.sunday}
			<li class="narrow-only">
				<a href={cantHref(rail.sunday.id)} class="row">
					<span class="hi" data-hue="orange"><Icon name="user-x" size={20} /></span>
					<span class="txt"><span class="name">I can't make it</span></span>
					<span class="chev" aria-hidden="true"><Icon name="chevron" size={18} /></span>
				</a>
			</li>
		{/if}
		{#each switches as s (s.href)}
			<li>
				{#snippet inside()}
					<span class="hi" data-hue="indigo"><Icon name={s.icon} size={20} /></span>
					<span class="txt"><span class="name">{s.label}</span></span>
					<span class="chev" aria-hidden="true"><Icon name="chevron" size={18} /></span>
				{/snippet}
				{#if s.team}
					<form method="POST" action="/my/nav/team" class="switch-form">
						<input type="hidden" name="team" value={s.team} />
						{#if inLead(path)}<input type="hidden" name="lead" value="1" />{/if}
						<button type="submit" class="row switch">{@render inside()}</button>
					</form>
				{:else}
					<a href={s.href} class="row switch">{@render inside()}</a>
				{/if}
			</li>
		{/each}
		{#if shownLead.length}
			<li class="area">Lead</li>
			{#each shownLead as item (item.href)}{@render navRow(item)}{/each}
		{/if}
		{#each shownRest as item, i (item.href)}
			{#if !needle && i === 0 && lead > 0 && focus.leadLabel}
				<li class="area">{focus.leadLabel}</li>
			{/if}
			{#if item.section && (needle ? i === 0 || item.section !== shownRest[i - 1]?.section : i >= lead && (i === lead || item.section !== shownRest[i - 1]?.section))}
				<li class="area">{areaName(item.section)}</li>
			{/if}
			{#if item.section === 'team' && canTeam && !admin && !worship && !staffOnly && (i === 0 || (item.group ?? 'you') !== (shownRest[i - 1]?.group ?? 'you') || shownRest[i - 1]?.section !== 'team') && (needle || i >= lead)}
				<li class="area sub">{groupName(item.group) ?? 'You'}</li>
			{/if}
			{@render navRow(item)}
		{/each}
		{#if needle && !shownRest.length && !shownOther.length && !shownLead.length}
			<li class="none">Nothing here matches "{q.trim()}".</li>
		{/if}
		{#if shownOther.length}
			<li class="area">{OTHER_TEAMS}</li>
			{#each shownOther as item (item.href)}{@render navRow(item)}{/each}
		{/if}
		{#if (admin || staffOnly) && can(roles, 'admin.enter') && !needle}
			<!-- The leaders' index: every leader page behind the seven destinations. -->
			<li class="area">Find a page</li>
			{@render navRow(allPages)}
		{/if}
		<li class="area">Help</li>
		{#if page.data.tours}
			<li>
				<button
					type="button"
					class="row quiet"
					onclick={() => {
						more = false;
						tourStore.helpOpen = true;
					}}
				>
					<span class="hi" data-hue="orange"><Icon name="help" size={20} /></span>
					<span class="txt"><span class="name">Tours and help</span></span>
				</button>
			</li>
		{/if}
		{#if can(roles, 'feedback.send')}
			<li>
				<button
					type="button"
					class="row quiet"
					onclick={() => {
						more = false;
						openFeedback();
					}}
				>
					<span class="hi" data-hue="blue"><Icon name="mail" size={20} /></span>
					<span class="txt"><span class="name">Feedback</span></span>
				</button>
			</li>
		{/if}
		{#if canInstall}
			<li>
				<button
					type="button"
					class="row quiet"
					onclick={() => {
						more = false;
						void device.promptInstall();
					}}
				>
					<span class="hi" data-hue="slate"><Icon name="smartphone" size={20} /></span>
					<span class="txt">
						<span class="name">Install the app</span>
						<span class="blurb">Opens from your home screen</span>
					</span>
				</button>
			</li>
		{/if}
		<li>
			<a href="/" class="row quiet">
				<span class="hi" data-hue="cyan"><Icon name="globe" size={20} /></span>
				<span class="txt"><span class="name">Public site</span></span>
				<span class="chev" aria-hidden="true"><Icon name="chevron" size={18} /></span>
			</a>
		</li>
		<li class="area">Appearance</li>
		<li class="theme-row"><ThemeChoice /></li>
		<li class="theme-row"><TextSizeChoice /></li>
		{#if page.data.rota}
			<li class="rule" role="separator"></li>
			<li>
				<form method="POST" action="/sign-out">
					<button type="submit" class="row quiet">
						<span class="hi" data-hue="slate"><Icon name="arrow-right" size={20} /></span>
						<span class="txt"><span class="name">Sign out</span></span>
					</button>
				</form>
			</li>
		{/if}
	</ul>
	<div class="more-made"><StudioCredit align="center" /></div>
</Sheet>

<style>
	.more-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
	}
	.more-made {
		padding: var(--s-4) 0 var(--s-2);
	}
	@media (min-width: 720px) {
		.narrow-only {
			display: none;
		}
	}
	.area {
		padding: var(--s-3) var(--s-3) var(--s-1);
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.area.sub {
		padding-top: var(--s-2);
		font-weight: var(--w-medium);
	}
	.more-find {
		padding-bottom: var(--s-2);
	}
	.none {
		padding: var(--s-3);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	/* A hairline that closes a group: nothing general sits under "Other teams". */
	.rule {
		margin: var(--s-2) var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.theme-row {
		padding: var(--s-3) var(--s-4);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--row-phone);
		padding: var(--s-1h) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}
	.hi {
		flex: none;
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: var(--r-sm);
		background: var(--huebg);
		color: var(--hue);
	}
	.row[aria-current='page'] {
		background: var(--accbg);
		color: var(--acc);
		font-weight: var(--w-bold);
	}
	.switch-form {
		display: contents;
	}
	.row.switch {
		margin-bottom: var(--s-1);
		box-shadow: var(--ring);
	}
	/* The name, and under it one line on what the place is for. */
	.txt {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: var(--s-h);
	}
	.name {
		line-height: var(--lh-snug);
	}
	.blurb {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
		line-height: var(--lh-snug);
	}
	.chev {
		flex: none;
		display: grid;
		color: var(--ink3);
	}
	.row[aria-current='page'] .blurb,
	.row[aria-current='page'] .chev {
		color: inherit;
	}
	.row.quiet {
		color: var(--ink2);
	}
	.row:active {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	/* Unread For you items: a number at the row's end, a dot on More (its label says how many). */
	.count {
		flex: none;
		min-width: var(--s-6);
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--sf);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: 22px; /* raw-ok: line box equals the 22px count badge height */
		text-align: center;
	}
	.dot {
		position: absolute;
		top: var(--s-1);
		right: var(--s-3);
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--acc);
		box-shadow: 0 0 0 var(--ring-w-2) var(--bar);
	}
	/* Things waiting on a leader, on the Today item: a quiet number, never red. */
	/* More's badge in words ("Chat 10"): it grows leftwards over the icon, never off the bar. */
	.num.word {
		padding: 0 var(--s-2);
		white-space: nowrap;
	}
	.num {
		position: absolute;
		top: 0;
		right: var(--s-1);
		min-width: var(--s-5);
		padding: 0 var(--s-1);
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--sf);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--s-5);
		text-align: center;
		box-shadow: 0 0 0 var(--ring-w-2) var(--bar);
	}
	.more {
		border: 0;
		background: transparent;
		font-family: inherit;
		cursor: pointer;
	}
	.bar {
		background: color-mix(in srgb, var(--bar) 92%, transparent);
		/* Prefixed line first: the build's CSS minifier keeps only the last of the pair,
		   and Chrome ignores the -webkit- one. */
		-webkit-backdrop-filter: blur(12px);
		backdrop-filter: blur(12px);
		border-top: 1px solid var(--ln);
		padding: var(--s-h) var(--s-1h) max(var(--s-h), env(safe-area-inset-bottom));
		/* Named on the blurred element itself, never a wrapper (vault gotcha: a named
		   ancestor stops backdrop-filter from seeing the page). */
		view-transition-name: tabbar;
	}
	/* One row whatever the count: four places, or five with a leader's Lead (lead-nav.ts). */
	.inner {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
	}
	.item {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-start;
		gap: var(--s-h);
		min-height: 52px;
		padding-top: var(--s-h);
		text-decoration: none;
		text-align: center;
		line-height: var(--lh-head);
		color: var(--ink3);
		font-size: var(--tab-label);
		font-weight: var(--w-semi);
		min-width: 0;
	}
	/* One line, never crowding a neighbour: a long label ends in an ellipsis. */
	.lbl {
		max-width: 100%;
		padding: 0 var(--s-h);
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	/* Large text: a long label takes a second line instead of being cut. */
	:global(:root[data-text='large']) .lbl {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		white-space: normal;
		overflow-wrap: anywhere;
		padding: 0;
	}
	.item.on {
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	.icon {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 56px;
		height: 32px;
		border-radius: var(--r-pill);
	}
	/* The active pill is one named element, so it glides to the new tab on page change. */
	.pill {
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: var(--accbg);
		view-transition-name: tab-indicator;
	}
	.icon {
		color: var(--hue, var(--ink3));
	}
	.pill {
		background: var(--huebg, var(--accbg));
	}
	.item:active .icon {
		transform: scale(0.92);
	}
	.icon {
		transition: transform var(--dur-1) var(--press);
	}
	.item.on {
		color: var(--acc);
	}
</style>
