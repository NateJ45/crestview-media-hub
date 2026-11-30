<script lang="ts">
	// Wide-screen navigation for the signed-in areas: brand, a workspace switcher (My Sundays
	// or Coordinators, only for people who can enter both) and the workspace's own destinations.
	// Search, the person's menu and the sync state live in the top rail (TopRail). One navigation,
	// not two: the coordinator pages' views are tabs inside the page (ui/Tabs). See docs/DESIGN.md
	// "Frame" and "Top rail".
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import { navTour } from '#lib/tours/nav-keys.js';
	import { can } from '#lib/capabilities.js';
	import logo from '#lib/assets/crestview-logo-ondark.svg';
	import {
		NAV_SECTIONS,
		guestWorkspace,
		inWorship,
		teamWorkspace,
		workspaceCurrent,
		worshipCurrent,
		worshipWorkspace
	} from '#lib/team.js';
	import { adminGroupOf, adminGroupsFor, inAdmin } from '#lib/admin-nav.js';
	import { hubHome } from '#lib/hub-home.js';
	import { GROUP_SEM, sem, semKeyForPath } from '#lib/semantics.js';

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
	// The team and worship workspaces share one shape: Schedule, Academy, Team. Church staff
	// off the rota have only the guides.
	const worshipNow = $derived(workspace === 'worship');
	const areas = $derived.by(() => {
		const items = worshipNow ? worshipWorkspace : canTeam ? teamWorkspace : guestWorkspace;
		return NAV_SECTIONS.map((s) => ({
			id: s.id,
			label: !worshipNow && !canTeam ? 'Read' : s.label,
			items: items.filter((i) => i.section === s.id)
		})).filter((s) => s.items.length);
	});
	const current = $derived(worshipNow ? worshipCurrent : workspaceCurrent);
	const entryFor = (href: string) => sem(semKeyForPath(href) ?? 'fallback');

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

<aside class="side" data-tour-chrome>
	<a href={hubHome(roles, path)} class="brand" aria-label="Media Team, hub home">
		<img src={logo} alt="Crestview Presbyterian Church" width="200" height="48" />
		<span class="team">Media Team</span>
	</a>

	{#if options.length > 1}
		<nav
			aria-label="Workspace"
			class="switch"
			class:three={options.length > 2}
			data-tour="workspace-switch"
		>
			{#each options as o (o.id)}
				<a
					href={o.href}
					class="opt"
					class:on={workspace === o.id}
					aria-current={workspace === o.id ? 'true' : undefined}
				>
					{#if workspace === o.id}<span class="thumb" aria-hidden="true"></span>{/if}
					{o.label}
				</a>
			{/each}
		</nav>
	{/if}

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
					<div class="group" data-tour={s.id === 'run' ? 'admin-run' : 'admin-manage'}>
						<p class="group-label" id="g-{s.id}">{s.label}</p>
						<ul aria-labelledby="g-{s.id}">
							{#each s.items as g (g.key)}
								{@const on = g.key === currentGroup}
								{@const e = sem(GROUP_SEM[g.key])}
								<li>
									<a
										href={g.href}
										class="link"
										class:on
										aria-current={on ? 'page' : undefined}
										data-tour={navTour(g.href)}
									>
										{#if on}<span class="mark" aria-hidden="true"></span>{/if}<span
											class="ni"
											data-hue={e.hue}
										>
											<Icon name={e.icon} size={18} />
										</span>{g.label}
									</a>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			{/each}
		{:else}
			{#each areas as s (s.id)}
				<div class="group">
					<p class="group-label" id="g-{s.id}">{s.label}</p>
					<ul aria-labelledby="g-{s.id}">
						{#each s.items as item (item.href)}
							{@const on = current(path, item.href)}
							{@const e = entryFor(item.href)}
							<li>
								<a
									href={item.href}
									class="link"
									class:on
									aria-current={on ? 'page' : undefined}
									data-tour={navTour(item.href)}
								>
									{#if on}<span class="mark" aria-hidden="true"></span>{/if}<span
										class="ni"
										data-hue={e.hue}
									>
										<Icon name={e.icon} size={18} />
									</span>{item.label}{#if item.href === '/my/for-you' && forYou > 0}<span
											class="count"
										>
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
		color: #032868;
		font-weight: 700;
	}
	/* The filled option is one named element, so it slides when the workspace changes. */
	.opt {
		position: relative;
		isolation: isolate;
	}
	.thumb {
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: #ffffff;
		view-transition-name: ws-thumb;
		pointer-events: none;
	}
	/* The destination's icon on a tile of its own hue, bright enough for the navy. */
	.ni {
		flex: none;
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		margin-left: -4px;
		border-radius: 8px;
		background: color-mix(in srgb, var(--huenav) 18%, transparent);
		color: var(--huenav);
	}
	.link.on .ni {
		background: color-mix(in srgb, var(--huenav) 30%, transparent);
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
	/* The links take the spare height and scroll if the window is short. */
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
		.brand img {
			max-width: 168px;
		}
	}
</style>
