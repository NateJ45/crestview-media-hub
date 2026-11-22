<script lang="ts">
	// Phone tab bar. The public hub's four places, the team area's four, or inside the
	// coordinator area (/admin) its three main pages plus the way back to My Sundays.
	import { page } from '$app/state';
	import { tabItems } from '#lib/content/hub.js';
	import { teamCurrent, teamNav } from '#lib/team.js';
	import Icon from './Icon.svelte';
	import { can } from '#lib/capabilities.js';

	let { area = 'hub' }: { area?: 'hub' | 'team' } = $props();

	const adminTabs = [
		{ href: '/admin', label: 'Overview', icon: 'home', cap: 'admin.enter' },
		{ href: '/admin/schedule', label: 'Schedule', icon: 'calendar', cap: 'rota.read' },
		{ href: '/admin/roster', label: 'Roster', icon: 'team', cap: 'rota.read' },
		{ href: '/my', label: 'My Sundays', icon: 'user', cap: 'team.enter' }
	] as const;
	// Editors and church staff see only the tabs they may open.
	// Church staff off the rota have no Sundays: Overview and the guides instead.
	const sundays = $derived(can(page.data.myRoles, 'team.enter'));
	const staffTabs = [
		{ href: '/admin', label: 'Overview', icon: 'home' },
		{ href: '/wiki', label: 'Guides', icon: 'book' }
	] as const;
	const adminShown = $derived([
		...adminTabs.filter((t) => can(page.data.myRoles, t.cap)),
		...(sundays ? [] : [staffTabs[1]])
	]);
	const path = $derived(page.url.pathname.replace(/\/+$/, '') || '/');
	const admin = $derived(area === 'team' && (path === '/admin' || path.startsWith('/admin/')));
	const items = $derived(
		admin ? adminShown : area === 'team' ? (sundays ? teamNav : staffTabs) : tabItems
	);
	// In /admin, Overview also covers the pages with no tab of their own (Setup, Logs...).
	const isCurrent = (href: string) =>
		admin
			? href === '/admin'
				? !adminTabs.some((t) => t.href !== '/admin' && t.href !== '/my' && path.startsWith(t.href))
				: href !== '/my' && path.startsWith(href)
			: area === 'team'
				? teamCurrent(page.url.pathname, href)
				: href === '/'
					? page.url.pathname === '/'
					: page.url.pathname.startsWith(href);
</script>

<nav aria-label={admin ? 'Coordinators' : area === 'team' ? 'Team' : 'Hub'} class="bar">
	<div class="inner">
		{#each items as item (item.href)}
			<a
				href={item.href}
				class="tap item"
				class:on={isCurrent(item.href)}
				aria-current={isCurrent(item.href) ? 'page' : undefined}
			>
				<span class="icon">
					{#if isCurrent(item.href)}<span class="pill" aria-hidden="true"></span>{/if}
					<Icon name={item.icon} />
				</span>
				{item.label}
			</a>
		{/each}
	</div>
</nav>

<style>
	.bar {
		background: color-mix(in srgb, var(--bar) 92%, transparent);
		/* Prefixed line first: the build's CSS minifier keeps only the last of the pair,
		   and Chrome ignores the -webkit- one. */
		-webkit-backdrop-filter: blur(12px);
		backdrop-filter: blur(12px);
		border-top: 1px solid var(--ln);
		padding: 8px 6px max(16px, env(safe-area-inset-bottom));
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
		gap: 4px;
		min-height: 56px;
		padding-top: 2px;
		text-decoration: none;
		text-align: center;
		line-height: 1.2;
		color: var(--ink3);
		font-size: 14px;
		font-weight: 600;
	}
	.item.on {
		color: var(--ink);
		font-weight: 700;
	}
	.icon {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 60px;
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
	.on .icon {
		color: var(--acc);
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
