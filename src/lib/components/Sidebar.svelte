<script lang="ts">
	// Wide-screen navigation for the signed-in areas: brand, a workspace switcher (My Sundays
	// or Coordinators, only for people who can enter both), the workspace's own destinations,
	// and one compact row for the person (AccountMenu: appearance, text size, public site, sign
	// out). One navigation, not two: the coordinator pages' views are tabs inside the page
	// (ui/Tabs). See docs/DESIGN.md "Frame".
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import SyncState from './SyncState.svelte';
	import AccountMenu from './AccountMenu.svelte';
	import { can } from '#lib/capabilities.js';
	import logo from '#lib/assets/crestview-logo-ondark.svg';
	import {
		inWorship,
		teamWorkspace,
		workspaceCurrent,
		worshipCurrent,
		worshipWorkspace
	} from '#lib/team.js';
	import { adminGroupOf, adminGroupsFor, inAdmin } from '#lib/admin-nav.js';
	import { openSearch } from './wiki/search-state.svelte.js';
	import { hubHome } from '#lib/hub-home.js';

	let { who = null }: { who?: { rota: string; role: string } | null } = $props();

	const path = $derived(page.url.pathname);
	const roles = $derived(page.data.myRoles);
	const canTeam = $derived(can(roles, 'team.enter'));
	const canAdmin = $derived(can(roles, 'admin.enter'));
	const canWorship = $derived(can(roles, 'worship.enter'));
	// Someone with only a worship role has no Sundays: every page outside the editors is the
	// Worship workspace. People with Sundays and a worship role switch between them.
	const workspace = $derived<'team' | 'worship' | 'admin'>(
		inAdmin(path) ? 'admin' : inWorship(path) || (canWorship && !canTeam) ? 'worship' : 'team'
	);
	// Unread "For you" items (team layout data; for-you.ts).
	const forYou = $derived(Number((page.data as { forYou?: number }).forYou ?? 0));

	const groups = $derived(adminGroupsFor(roles));
	const currentGroup = $derived(adminGroupOf(path));
	const sections = $derived([
		{ id: 'run', label: 'Run the team', items: groups.filter((g) => g.section === 'run') },
		{ id: 'manage', label: 'Manage', items: groups.filter((g) => g.section === 'manage') }
	]);
	// The workspaces this person can switch between (the switcher shows when there are two or more).
	// The editors' workspace opens at its first page: a worship leader has no rota overview.
	const options = $derived([
		...(canTeam ? [{ id: 'team', href: '/my', label: 'My Sundays' }] : []),
		...(canWorship ? [{ id: 'worship', href: '/worship', label: 'Worship' }] : []),
		...(canAdmin
			? [
					{
						id: 'admin',
						href: groups[0]?.href ?? '/admin',
						label: can(roles, 'rota.read') ? 'Coordinators' : 'Editing'
					}
				]
			: [])
	]);
	// Church staff off the rota have no Sundays: only the guides in the team workspace.
	const teamItems = $derived(
		canTeam ? teamWorkspace : teamWorkspace.filter((i) => i.href === '/wiki')
	);
	const teamSections = $derived(
		canTeam
			? [
					{
						id: 'sundays',
						label: 'Your Sundays',
						items: teamItems.filter((i) => i.section === 'sundays')
					},
					{ id: 'team', label: 'The team', items: teamItems.filter((i) => i.section === 'team') }
				]
			: [{ id: 'team', label: 'Read', items: teamItems }]
	);

	// A fade at the edge with more links behind it, as Tabs does: a visible hint that it scrolls.
	let scroller = $state<HTMLElement>();
	let more = $state({ up: false, down: false });
	function measure() {
		if (!scroller) return;
		const max = scroller.scrollHeight - scroller.clientHeight;
		more = { up: scroller.scrollTop > 2, down: scroller.scrollTop < max - 2 };
	}
	$effect(() => {
		if (!scroller) return;
		const ro = new ResizeObserver(measure);
		ro.observe(scroller);
		return () => ro.disconnect();
	});
</script>

<aside class="side">
	<a href={hubHome(roles, path)} class="brand" aria-label="Media Team, hub home">
		<img src={logo} alt="Crestview Presbyterian Church" width="200" height="48" />
		<span class="team">Media Team</span>
	</a>

	{#if options.length > 1}
		<nav aria-label="Workspace" class="switch" class:three={options.length > 2}>
			{#each options as o (o.id)}
				<a
					href={o.href}
					class="opt"
					class:on={workspace === o.id}
					aria-current={workspace === o.id ? 'true' : undefined}
				>
					{o.label}
				</a>
			{/each}
		</nav>
	{/if}

	<button type="button" class="search" data-search-opener onclick={() => openSearch()}>
		<Icon name="search" size={22} />
		<span>Search</span>
		<span class="kbd" aria-hidden="true">Ctrl K</span>
	</button>

	<nav
		aria-label={workspace === 'admin'
			? 'Coordinators'
			: workspace === 'worship'
				? 'Worship'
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
					<div class="group">
						<p class="group-label" id="g-{s.id}">{s.label}</p>
						<ul aria-labelledby="g-{s.id}">
							{#each s.items as g (g.key)}
								{@const on = g.key === currentGroup}
								<li>
									<a href={g.href} class="link" class:on aria-current={on ? 'page' : undefined}>
										{#if on}<span class="mark" aria-hidden="true"></span>{/if}<Icon
											name={g.icon}
										/>{g.label}
									</a>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			{/each}
		{:else if workspace === 'worship'}
			<div class="group">
				<p class="group-label" id="g-worship">Worship team</p>
				<ul aria-labelledby="g-worship">
					{#each worshipWorkspace as item (item.href)}
						{@const on = worshipCurrent(path, item.href)}
						<li>
							<a href={item.href} class="link" class:on aria-current={on ? 'page' : undefined}>
								{#if on}<span class="mark" aria-hidden="true"></span>{/if}<Icon
									name={item.icon}
								/>{item.label}
							</a>
						</li>
					{/each}
				</ul>
			</div>
		{:else}
			{#each teamSections as s (s.id)}
				<div class="group">
					<p class="group-label" id="g-{s.id}">{s.label}</p>
					<ul aria-labelledby="g-{s.id}">
						{#each s.items as item (item.href)}
							{@const on = workspaceCurrent(path, item.href)}
							<li>
								<a href={item.href} class="link" class:on aria-current={on ? 'page' : undefined}>
									{#if on}<span class="mark" aria-hidden="true"></span>{/if}<Icon
										name={item.icon}
									/>{item.label}{#if item.href === '/my/for-you' && forYou > 0}<span class="count">
											{forYou}<span class="visually-hidden"> new</span>
										</span>{/if}
								</a>
							</li>
						{/each}
					</ul>
				</div>
			{/each}
		{/if}
	</nav>

	<div class="foot">
		{#if who && workspace === 'admin'}<SyncState compact />{/if}
		{#if who}<AccountMenu {who} />{/if}
	</div>
</aside>

<style>
	/* Workspace switcher: two worded options, the active one filled (shape, not only colour). */
	.switch {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 4px;
		padding: 4px;
		margin-top: calc(var(--s-2) * -1);
		border-radius: var(--r-md);
		background: var(--side-hover);
		box-shadow: inset 0 0 0 1px var(--side-line);
	}
	/* Three workspaces do not fit side by side at 240px: one full-width option each. */
	.switch.three {
		grid-template-columns: 1fr;
	}
	.opt {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-height: var(--btn-h-lg);
		padding: 0 6px;
		white-space: nowrap;
		border-radius: calc(var(--r-md) - 3px);
		color: var(--side-ink);
		font-size: var(--t-base);
		font-weight: 600;
		line-height: 1.15;
		text-align: center;
		text-decoration: none;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	/* At 240px two icons plus words do not fit on one line; the filled option is the marker. */
	.opt :global(svg) {
		display: none;
	}
	.opt:hover {
		color: var(--side-ink-strong);
	}
	.opt.on {
		background: #ffffff;
		color: #032868;
		font-weight: 700;
	}
	.opt:focus-visible {
		outline: 3px solid #ffffff;
		outline-offset: 2px;
	}
	/* Unread "For you" items: a number in a pill at the row's end (never colour alone). */
	.count {
		margin-left: auto;
		min-width: 24px;
		padding: 0 7px;
		border-radius: var(--r-pill);
		background: #ffffff;
		color: #032868;
		font-size: var(--t-xs);
		font-weight: 700;
		line-height: 22px;
		text-align: center;
	}
	.foot {
		flex-shrink: 0;
		display: grid;
		gap: var(--s-2);
		padding-top: var(--s-3);
		border-top: 1px solid var(--side-line);
	}
	.foot > :global(.sync) {
		padding: 0 var(--s-3);
	}
	.side {
		position: sticky;
		top: 0;
		height: 100dvh;
		background: var(--chrome);
		color: #ffffff;
		display: flex;
		flex-direction: column;
		padding: var(--s-5) var(--s-3) var(--s-4);
		gap: clamp(12px, 3vh, 32px);
		view-transition-name: sidebar;
	}
	.brand {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 4px var(--s-3);
		color: #ffffff;
		text-decoration: none;
	}
	.brand img {
		display: block;
		width: 100%;
		max-width: 196px;
		height: auto;
	}
	.team {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--side-ink);
		padding-left: 2px;
	}
	.search {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h);
		margin-top: calc(var(--s-2) * -1);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-md);
		background: var(--side-hover);
		box-shadow: inset 0 0 0 1px var(--side-line);
		color: var(--side-ink-strong);
		font: inherit;
		font-size: var(--t-base);
		font-weight: 600;
		cursor: pointer;
		text-align: left;
	}
	.search:hover {
		background: var(--side-on);
	}
	.search:focus-visible {
		outline: 3px solid #ffffff;
		outline-offset: 3px;
	}
	.kbd {
		margin-left: auto;
		padding: 2px 8px;
		border-radius: 6px;
		background: rgba(255, 255, 255, 0.12);
		color: var(--side-ink);
		font-size: var(--t-xs);
		font-weight: 600;
	}
	/* The links take the spare height and scroll if the window is short, so the foot
	   (who is signed in, Sign out) is always in view. */
	.groups {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		scrollbar-width: thin;
		scrollbar-color: var(--side-line) transparent;
		display: flex;
		flex-direction: column;
		gap: clamp(8px, 2.6vh, 24px);
		margin: 0 calc(var(--s-3) * -1);
		padding: 3px var(--s-3);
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
		padding: 0 var(--s-3) 6px;
		font-size: var(--t-xs);
		font-weight: 600;
		color: var(--side-label);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.link {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--side-row);
		padding: 0 var(--s-3);
		border-radius: var(--r-md);
		color: var(--side-ink);
		font-size: var(--t-base);
		font-weight: 600;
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
		font-weight: 700;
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
		top: 12px;
		bottom: 12px;
		width: 4px;
		border-radius: 0 4px 4px 0;
		background: var(--side-mark);
	}
	a:focus-visible {
		outline: 3px solid #ffffff;
		outline-offset: 3px;
	}
	.link:focus-visible {
		outline-offset: -3px;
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
		.group-label {
			padding-bottom: 2px;
		}
		.search {
			min-height: var(--btn-h);
		}
		.brand img {
			max-width: 168px;
		}
	}
</style>
