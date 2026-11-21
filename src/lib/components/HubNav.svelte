<script lang="ts">
	// Phone tab bar. The public hub's four places, or the team area's four.
	import { page } from '$app/state';
	import { navItems } from '#lib/content/hub.js';
	import { teamCurrent, teamNav } from '#lib/team.js';
	import Icon from './Icon.svelte';

	let { area = 'hub' }: { area?: 'hub' | 'team' } = $props();

	const items = $derived(area === 'team' ? teamNav : navItems);
	const isCurrent = (href: string) =>
		area === 'team'
			? teamCurrent(page.url.pathname, href)
			: href === '/'
				? page.url.pathname === '/'
				: page.url.pathname.startsWith(href);
</script>

<nav aria-label={area === 'team' ? 'Team' : 'Hub'} class="bar">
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
