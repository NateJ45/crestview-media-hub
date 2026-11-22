<script lang="ts">
	// Wide-screen navigation, dashboard style (modelled on the studio-status
	// app): brand, grouped links, and a "this Sunday" status card at the foot.
	import { page } from '$app/state';
	import { navItems, thisSunday as fallbackSunday } from '#lib/content/hub.js';
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);
	import Icon from './Icon.svelte';
	import { can, roleLabel, type AnyRole } from '#lib/capabilities.js';
	import logo from '#lib/assets/crestview-logo-ondark.svg';
	import { teamCurrent, teamNav } from '#lib/team.js';
	import { openSearch } from './wiki/search-state.svelte.js';

	// In the team area the first group is the team's own pages and the foot shows who is signed in.
	let {
		area = 'hub',
		who = null
	}: { area?: 'hub' | 'team'; who?: { rota: string; role: string } | null } = $props();

	const isCurrent = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);

	const team = $derived(page.data.signedIn ? '/my' : '/team');
</script>

<aside class="side">
	<a href="/" class="brand">
		<img src={logo} alt="Crestview Presbyterian Church" width="200" height="48" />
		<span class="team">Media Team</span>
	</a>

	{#if area === 'team'}
		<button type="button" class="search" onclick={() => openSearch()}>
			<Icon name="search" size={22} />
			<span>Search</span>
			<span class="kbd" aria-hidden="true">Ctrl K</span>
		</button>
	{/if}

	<nav aria-label="Hub" class="groups">
		{#if area === 'team'}
			<div class="group">
				<p class="group-label" id="g-mine">
					{can(page.data.myRoles, 'team.enter') ? 'Your Sundays' : 'Read'}
				</p>
				<ul aria-labelledby="g-mine">
					{#each can(page.data.myRoles, 'team.enter') ? teamNav : [] as item (item.href)}
						{@const on = teamCurrent(page.url.pathname, item.href)}
						<li>
							<a href={item.href} class="link" class:on aria-current={on ? 'page' : undefined}>
								{#if on}<span class="mark" aria-hidden="true"></span>{/if}<Icon
									name={item.icon}
								/>{item.label}
							</a>
						</li>
					{/each}
					<li>
						<a
							href="/wiki"
							class="link"
							class:on={isCurrent('/wiki')}
							aria-current={isCurrent('/wiki') ? 'page' : undefined}
						>
							{#if isCurrent('/wiki')}<span class="mark" aria-hidden="true"></span>{/if}<Icon
								name="book"
							/>Guides
						</a>
					</li>
				</ul>
			</div>
		{/if}
		<div class="group">
			<p class="group-label" id="g-explore">Explore</p>
			<ul aria-labelledby="g-explore">
				{#each navItems as item (item.href)}
					<li>
						<a
							href={item.href}
							class="link"
							class:on={isCurrent(item.href)}
							aria-current={isCurrent(item.href) ? 'page' : undefined}
						>
							{#if isCurrent(item.href)}<span class="mark" aria-hidden="true"></span>{/if}<Icon
								name={item.icon}
							/>{item.label}
						</a>
					</li>
				{/each}
			</ul>
		</div>
		{#if area !== 'team' || can(page.data.myRoles, 'admin.enter')}
			<div class="group">
				<p class="group-label" id="g-team">Team</p>
				<ul aria-labelledby="g-team">
					{#if area !== 'team'}
						<li>
							<a
								href={team}
								class="link"
								class:on={isCurrent(team)}
								aria-current={isCurrent(team) ? 'page' : undefined}
							>
								{#if isCurrent(team)}<span class="mark" aria-hidden="true"></span>{/if}<Icon
									name="team"
								/>For the team
							</a>
						</li>
					{/if}
					{#if can(page.data.myRoles, 'admin.enter')}
						<li>
							<a
								href="/admin"
								class="link"
								class:on={isCurrent('/admin')}
								aria-current={isCurrent('/admin') ? 'page' : undefined}
							>
								{#if isCurrent('/admin')}<span class="mark" aria-hidden="true"></span>{/if}<Icon
									name="jobs"
								/>{can(page.data.myRoles, 'rota.read')
									? 'Coordinators'
									: can(page.data.myRoles, 'staff.overview')
										? 'Church overview'
										: 'Edit content'}
							</a>
						</li>
					{/if}
				</ul>
			</div>
		{/if}
	</nav>

	{#if area === 'team' && who}
		<div class="status">
			<a href={can(page.data.myRoles, 'team.enter') ? '/my/details' : '/admin'} class="who">
				<span class="avatar" aria-hidden="true">{who.rota.slice(0, 1)}</span>
				<span class="who-text">
					<span class="status-date">{who.rota}</span>
					<span class="status-row">{roleLabel(page.data.myRoles ?? [who.role as AnyRole])}</span>
				</span>
			</a>
			<form method="POST" action="/sign-out">
				<button class="out" type="submit">Sign out</button>
			</form>
		</div>
	{:else}
		<a href="/" class="status">
			<span class="status-title">This Sunday</span>
			<span class="status-date">{thisSunday.date.split(',')[0]}</span>
			{#each thisSunday.services as s (s.name)}
				<span class="status-row">
					<span class="dot" class:trad={s.name === 'Traditional'} aria-hidden="true"></span>
					{s.name}
					<span class="status-time">{s.time}</span>
				</span>
			{/each}
		</a>
	{/if}
</aside>

<style>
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
		min-height: 48px;
		margin-top: calc(var(--s-2) * -1);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-md);
		background: var(--side-hover);
		box-shadow: inset 0 0 0 1px var(--side-line);
		color: var(--side-ink-strong);
		font: inherit;
		font-size: 17px;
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
		font-size: 14px;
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
		font-size: 15px;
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
		min-height: 48px;
		padding: 0 var(--s-3);
		border-radius: var(--r-md);
		color: var(--side-ink);
		font-size: 17px;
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
	a.status:hover {
		background: rgba(255, 255, 255, 0.1);
	}
	.status-title {
		font-size: 15px;
		font-weight: 600;
		color: var(--side-label);
	}
	.status-date {
		font-size: 17px;
		font-weight: 700;
	}
	.status-row {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		color: var(--side-ink);
	}
	.status-time {
		margin-left: auto;
		color: var(--side-ink-strong);
		font-weight: 600;
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: var(--r-pill);
		background: var(--side-mark);
	}
	.dot.trad {
		background: #ffffff;
		box-shadow: 0 0 0 2px #6e8bc0;
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		color: #ffffff;
		text-decoration: none;
		min-height: var(--tap);
		border-radius: var(--r-sm);
	}
	.who-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.avatar {
		width: 44px;
		height: 44px;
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
	/* Short windows (a 900px laptop): tighter rows, still 44px targets, so nothing scrolls. */
	@media (max-height: 960px) {
		.side {
			padding-top: var(--s-4);
			gap: var(--s-3);
		}
		.link {
			min-height: var(--tap);
		}
		.group-label {
			padding-bottom: 2px;
		}
		.brand img {
			max-width: 168px;
		}
	}
</style>
