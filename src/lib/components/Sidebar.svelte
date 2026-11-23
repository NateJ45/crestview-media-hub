<script lang="ts">
	// Wide-screen navigation for the signed-in areas: brand, a workspace switcher (My Sundays
	// or Coordinators, only for people who can enter both), the workspace's own destinations,
	// a quiet link to the public site and the person's card. One navigation, not two: the
	// coordinator pages' views are tabs inside the page (ui/Tabs). See docs/DESIGN.md "Frame".
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import ThemeChoice from './ThemeChoice.svelte';
	import TextSizeChoice from './TextSizeChoice.svelte';
	import SyncState from './SyncState.svelte';
	import { can, roleLabel, type AnyRole } from '#lib/capabilities.js';
	import logo from '#lib/assets/crestview-logo-ondark.svg';
	import { teamWorkspace, workspaceCurrent } from '#lib/team.js';
	import { adminGroupOf, adminGroupsFor, inAdmin } from '#lib/admin-nav.js';
	import { openSearch } from './wiki/search-state.svelte.js';

	let { who = null }: { who?: { rota: string; role: string } | null } = $props();

	const path = $derived(page.url.pathname);
	const roles = $derived(page.data.myRoles);
	const canTeam = $derived(can(roles, 'team.enter'));
	const canAdmin = $derived(can(roles, 'admin.enter'));
	const workspace = $derived<'team' | 'admin'>(inAdmin(path) ? 'admin' : 'team');

	const groups = $derived(adminGroupsFor(roles));
	const currentGroup = $derived(adminGroupOf(path));
	const sections = $derived([
		{ id: 'run', label: 'Run the team', items: groups.filter((g) => g.section === 'run') },
		{ id: 'manage', label: 'Manage', items: groups.filter((g) => g.section === 'manage') }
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
</script>

<aside class="side">
	<a href="/" class="brand">
		<img src={logo} alt="Crestview Presbyterian Church" width="200" height="48" />
		<span class="team">Media Team</span>
	</a>

	{#if canTeam && canAdmin}
		<nav aria-label="Workspace" class="switch">
			<a
				href="/my"
				class="opt"
				class:on={workspace === 'team'}
				aria-current={workspace === 'team' ? 'true' : undefined}
			>
				<Icon name="calendar" size={20} />My Sundays
			</a>
			<a
				href="/admin"
				class="opt"
				class:on={workspace === 'admin'}
				aria-current={workspace === 'admin' ? 'true' : undefined}
			>
				<Icon name="jobs" size={20} />Coordinators
			</a>
		</nav>
	{/if}

	<button type="button" class="search" onclick={() => openSearch()}>
		<Icon name="search" size={22} />
		<span>Search</span>
		<span class="kbd" aria-hidden="true">Ctrl K</span>
	</button>

	<nav aria-label={workspace === 'admin' ? 'Coordinators' : 'Team'} class="groups">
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
									/>{item.label}
								</a>
							</li>
						{/each}
					</ul>
				</div>
			{/each}
		{/if}
	</nav>

	<a href="/" class="public"><Icon name="home" size={20} />Public site</a>

	<!-- Sync status sits ABOVE the theme control: the foot is anchored to the bottom, so a
	     status line that changes height moves the nav links, never the control below it. -->
	{#if who && workspace === 'admin'}<div class="sync-slot"><SyncState /></div>{/if}

	<div class="theme-slot">
		<ThemeChoice compact onDark />
		<TextSizeChoice compact onDark />
	</div>

	{#if who}
		<div class="status">
			<a href={canTeam ? '/my/details' : '/admin'} class="who">
				<span class="avatar" aria-hidden="true">{who.rota.slice(0, 1)}</span>
				<span class="who-text">
					<span class="status-date">{who.rota}</span>
					<span class="status-row">{roleLabel(roles ?? [who.role as AnyRole])}</span>
				</span>
			</a>
			<form method="POST" action="/sign-out">
				<button class="out" type="submit">Sign out</button>
			</form>
		</div>
	{/if}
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
	.public {
		flex-shrink: 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--side-row);
		padding: 0 var(--s-3);
		margin-top: calc(var(--s-2) * -1);
		border-radius: var(--r-md);
		color: var(--side-label);
		font-size: var(--t-sm);
		font-weight: 600;
		text-decoration: none;
	}
	.public:hover {
		color: var(--side-ink-strong);
		background: var(--side-hover);
	}
	.sync-slot {
		padding-bottom: var(--s-3);
		margin-bottom: var(--s-1);
		border-bottom: 1px solid var(--side-line);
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
	.theme-slot {
		flex-shrink: 0;
		display: grid;
		gap: var(--s-2);
	}
	.status {
		flex-shrink: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: var(--s-4);
		border-radius: var(--r-md);
		background: rgba(255, 255, 255, 0.07);
		box-shadow: inset 0 0 0 1px var(--side-line);
		color: #ffffff;
		text-decoration: none;
	}
	.status-date {
		font-size: var(--t-base);
		font-weight: 700;
	}
	.status-row {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		color: var(--side-ink);
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		color: #ffffff;
		text-decoration: none;
		min-height: var(--side-row);
		border-radius: var(--r-sm);
	}
	.who-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.avatar {
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		border-radius: var(--r-pill);
		background: rgba(255, 255, 255, 0.14);
		box-shadow: inset 0 0 0 2px var(--side-mark);
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
	}
	.out {
		margin-top: 6px;
		min-height: var(--btn-h);
		width: 100%;
		border: 1px solid rgba(255, 255, 255, 0.28);
		border-radius: var(--r-pill);
		background: transparent;
		color: #ffffff;
		font: inherit;
		font-size: var(--t-sm);
		font-weight: 700;
		cursor: pointer;
	}
	.out:hover {
		background: rgba(255, 255, 255, 0.1);
	}
	.out:focus-visible,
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
		.status {
			padding: var(--s-3);
			gap: 2px;
		}
		.sync-slot {
			padding-bottom: var(--s-2);
			margin-bottom: 0;
		}
		.out {
			margin-top: 2px;
		}
		.brand img {
			max-width: 168px;
		}
	}
</style>
