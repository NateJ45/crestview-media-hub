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
				<span class="icon"><Icon name={item.icon} /></span>
				{item.label}
			</a>
		{/each}
	</div>
</nav>

<style>
	.bar {
		background: color-mix(in srgb, var(--bar) 92%, transparent);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		border-top: 1px solid var(--ln);
		padding: 8px 6px max(16px, env(safe-area-inset-bottom));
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
		display: flex;
		align-items: center;
		justify-content: center;
		width: 60px;
		height: 32px;
		border-radius: var(--r-pill);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.on .icon {
		background: var(--accbg);
		color: var(--acc);
	}
	.item.on {
		color: var(--acc);
	}
</style>
