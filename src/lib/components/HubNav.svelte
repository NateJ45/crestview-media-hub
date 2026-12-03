<script lang="ts">
	// Phone tab bar of the signed-in areas: three places and "More". In the team workspace My
	// Sundays, This Sunday, Checklist; in the coordinator workspace Overview, Sundays, People.
	// "More" opens a sheet with the rest (compact rows), the other workspace, the public site
	// and Sign out. The public pages have the Dock instead. See docs/DESIGN.md "Frame".
	import { page } from '$app/state';
	import {
		NAV_SECTIONS,
		inWorship,
		type NavItem,
		workspaceCurrent,
		worshipCurrent,
		worshipWorkspace
	} from '#lib/team.js';
	import { adminGroupOf, adminGroupsFor, inAdmin } from '#lib/admin-nav.js';
	import { focusNav, OTHER_TEAMS } from '#lib/team-focus.js';
	import Icon from './Icon.svelte';
	import { navTour } from '#lib/tours/nav-keys.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import { sem, semKeyForPath } from '#lib/semantics.js';
	import Sheet from './ui/Sheet.svelte';
	import { openFeedback } from './feedback/feedback-state.svelte.js';
	import ThemeChoice from './ThemeChoice.svelte';
	import TextSizeChoice from './TextSizeChoice.svelte';
	import { can } from '#lib/capabilities.js';
	import { cantHref, needsLabel, railPlan, railWorkspace, type RailData } from '#lib/top-rail.js';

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
	}

	const roles = $derived(page.data.myRoles);
	const canTeam = $derived(can(roles, 'team.enter'));
	const canAdmin = $derived(can(roles, 'admin.enter'));
	const youthOn = $derived(page.data.youthOn === true);
	const path = $derived(page.url.pathname.replace(/\/+$/, '') || '/');
	const admin = $derived(inAdmin(path));

	// Coordinator workspace: the destinations this person may open, three in the bar.
	const groupNow = $derived(adminGroupOf(path));
	const groups = $derived<Item[]>(
		adminGroupsFor(roles).map((g) => ({
			href: g.href,
			label: g.label,
			icon: g.icon as IconName,
			on: g.key === groupNow
		}))
	);
	// Team workspace. Church staff off the rota: Overview and the guides. With the hub setting
	// teamFocus on (docs/TEAMS-PLAN.md) the three places and More come from the person's teams, and
	// what is not theirs sits under "Other teams"; off, or "Show everything", it is today's bar.
	const focus = $derived(
		focusNav({
			roles,
			focusOn: page.data.focus?.on === true,
			showEverything: page.data.focus?.showEverything,
			youthOn,
			creativeSundays: page.data.focus?.creativeSundays
		})
	);
	const lit = (items: readonly NavItem[]): Item[] =>
		items.map((i) => ({ ...i, on: workspaceCurrent(path, i.href) }));
	const overview: Item[] = $derived(
		canAdmin && !canTeam
			? [{ href: '/admin', label: 'Overview', icon: 'home' as const, on: false }]
			: []
	);
	// A focused guest keeps the bar to the three places the teams rank; Overview (the editors' entry)
	// leads More instead of taking a place.
	const staffAll = $derived<Item[]>([...overview, ...lit(focus.bar)]);
	const staffBar = $derived<Item[]>(focus.focused ? lit(focus.bar) : staffAll);
	const staffRest = $derived<Item[]>(focus.focused ? overview : []);
	const mine = $derived<Item[]>(lit(focus.bar));

	// Worship workspace: Overview, Order of service and the Academy in the bar, News in More.
	// Someone with only a worship role has no Sundays, so every page outside the editors is this one.
	const canWorship = $derived(can(roles, 'worship.enter'));
	const worship = $derived(!admin && (inWorship(path) || (canWorship && !canTeam)));
	const otherTeams = $derived<Item[]>(admin || worship ? [] : lit(focus.other));
	// Rows at the top of More that belong to a second team: drawn without an area heading.
	const lead = $derived(canTeam && !admin && !worship ? focus.lead : 0);
	const worshipItems = $derived<Item[]>(
		worshipWorkspace.map((i) => ({ ...i, on: worshipCurrent(path, i.href) }))
	);
	const bar = $derived<Item[]>(
		admin
			? groups.slice(0, 3)
			: worship
				? worshipItems.filter((i) => i.bar)
				: canTeam
					? mine
					: staffBar
	);
	const rest = $derived<Item[]>(
		admin
			? groups.slice(3)
			: worship
				? worshipItems.filter((i) => !i.bar)
				: canTeam
					? lit(focus.more)
					: [...staffRest, ...lit(focus.more)]
	);
	// The other workspaces this person can open, for the foot of More. The editors' workspace
	// opens at its first page: a worship leader has no rota overview.
	const switches = $derived<{ href: string; label: string; icon: IconName }[]>([
		...(canTeam && (admin || worship)
			? [{ href: '/my', label: 'Switch to My Sundays', icon: 'calendar' as const }]
			: []),
		...(canWorship && !worship
			? [{ href: '/worship', label: 'Switch to Worship', icon: 'mic' as const }]
			: []),
		...(canAdmin && !admin && (canTeam || canWorship)
			? [
					{
						href: groups[0]?.href ?? '/admin',
						label: can(roles, 'rota.read') ? 'Switch to Leaders' : 'Switch to editing',
						icon: 'jobs' as const
					}
				]
			: [])
	]);
	// "More" names the area over its rows (Schedule, Team); the coordinator rows have none.
	const areaName = (id: string | undefined) => NAV_SECTIONS.find((s) => s.id === id)?.label;
	const moreOn = $derived(!bar.some((b) => b.on));

	// Unread 'For you' items (team layout data): on the More button and the For you row.
	const forYou = $derived(!admin ? Number((page.data as { forYou?: number }).forYou ?? 0) : 0);
	// The count sits on For you where it is a place in the bar; More shows it only when For you is inside.
	const moreDot = $derived(forYou > 0 && !bar.some((b) => b.href === '/my/for-you'));

	// The rail's quick action sits in the header from 700px; below that it is the first row here.
	const rail = $derived((page.data as { rail?: RailData }).rail);
	const quick = $derived(rail ? railPlan(roles, railWorkspace(roles, path), rail).quick : null);

	// Icon and hue from the one map; the nav lists keep their own icon as the fallback.
	const look = (href: string, icon: IconName) => {
		const key = semKeyForPath(href);
		return key ? sem(key) : { icon, hue: 'slate' as const };
	};

	let more = $state(false);
	// A link in the sheet navigates inside the app, so close it then.
	$effect(() => {
		void path;
		more = false;
	});
</script>

<nav aria-label={admin ? 'Leaders' : worship ? 'Worship' : 'Team'} class="bar">
	<div class="inner" data-tour={admin ? 'admin-run' : undefined}>
		{#each bar as item (item.href)}
			{@const e = look(item.href, item.icon)}
			<a
				href={item.href}
				class="tap item"
				class:on={item.on}
				aria-current={item.on ? 'page' : undefined}
				data-tour={navTour(item.href)}
			>
				<span class="icon" data-hue={e.hue}>
					{#if item.on}<span class="pill" aria-hidden="true"></span>{/if}
					<Icon name={e.icon} />
					{#if item.href === '/my/for-you' && forYou > 0}<span class="dot" aria-hidden="true"
						></span>{/if}
				</span>
				<span class="lbl">
					{item.short ?? item.label}{#if item.href === '/my/for-you' && forYou > 0}<span
							class="visually-hidden"
						>
							, {forYou} new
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
				{#if moreDot && !rest.some((r) => r.on) && !otherTeams.some((r) => r.on)}<span
						class="dot"
						aria-hidden="true"
					></span>{/if}
			</span>
			<span class="lbl">
				More{#if moreDot}<span class="visually-hidden">, {forYou} new for you</span>{/if}
			</span>
		</button>
	</div>
</nav>

<Sheet bind:open={more} title="More">
	<ul class="more-list">
		{#if quick === 'cant' && rail?.sunday}
			<li class="narrow-only">
				<a href={cantHref(rail.sunday.id)} class="row">
					<span class="hi" data-hue="orange"><Icon name="user-x" size={20} /></span>I can't make it
				</a>
			</li>
		{/if}
		{#each rest as item, i (item.href)}
			{@const e = look(item.href, item.icon)}
			{#if i === 0 && lead > 0 && focus.leadLabel}
				<li class="area">{focus.leadLabel}</li>
			{/if}
			{#if item.section && i >= lead && (i === lead || item.section !== rest[i - 1]?.section)}
				<li class="area">{areaName(item.section)}</li>
			{/if}
			<li>
				<a href={item.href} class="row" aria-current={item.on ? 'page' : undefined}>
					<span class="hi" data-hue={e.hue}>
						<Icon name={e.icon} size={20} />
					</span>{item.label}{#if item.href === '/my/for-you' && forYou > 0}<span class="count">
							{forYou}<span class="visually-hidden"> new</span>
						</span>{/if}
				</a>
			</li>
		{/each}
		{#if otherTeams.length}
			<li class="area">{OTHER_TEAMS}</li>
			{#each otherTeams as item (item.href)}
				{@const e = look(item.href, item.icon)}
				<li>
					<a href={item.href} class="row" aria-current={item.on ? 'page' : undefined}>
						<span class="hi" data-hue={e.hue}>
							<Icon name={e.icon} size={20} />
						</span>{item.label}
					</a>
				</li>
			{/each}
		{/if}
		{#if rest.length || otherTeams.length}
			<li class="rule" role="separator"></li>
		{/if}
		{#each switches as s (s.href)}
			<li>
				<a href={s.href} class="row switch">
					<span class="hi" data-hue="indigo"><Icon name={s.icon} size={20} /></span>{s.label}
				</a>
			</li>
		{/each}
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
					<span class="hi" data-hue="orange"><Icon name="help" size={20} /></span>Tours and help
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
					<Icon name="mail" size={22} />Feedback
				</button>
			</li>
		{/if}
		<li>
			<a href="/" class="row quiet">
				<span class="hi" data-hue="cyan"><Icon name="globe" size={20} /></span>Public site
			</a>
		</li>
		<li class="rule" role="separator"></li>
		<li class="theme-row"><ThemeChoice /></li>
		<li class="theme-row"><TextSizeChoice /></li>
		{#if page.data.rota}
			<li>
				<form method="POST" action="/sign-out">
					<button type="submit" class="row quiet">
						<span class="hi" data-hue="slate"><Icon name="arrow-right" size={20} /></span>Sign out
					</button>
				</form>
			</li>
		{/if}
	</ul>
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
		min-height: var(--btn-h-lg);
		padding: 0 var(--s-3);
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
	.row.switch {
		margin-top: var(--s-2);
		box-shadow: var(--ring);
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
		margin-left: auto;
		min-width: 24px;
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
		box-shadow: 0 0 0 2px var(--bar); /* raw-ok: ring in the --bar colour */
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
	.inner {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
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
