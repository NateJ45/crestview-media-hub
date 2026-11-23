<script lang="ts">
	// The public pages' navigation from 1024px: one navy bar across the top (the sidebar is
	// for the signed-in areas only). Brand, the public places, then the way into the team
	// area and the one action every public page shares. See docs/DESIGN.md "Frame".
	import { page } from '$app/state';
	import { navItems } from '#lib/content/hub.js';
	import { tryHref } from '#lib/content/involved.js';
	import logo from '#lib/assets/crestview-logo-ondark.svg';
	import Icon from './Icon.svelte';

	const isCurrent = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
	const signedIn = $derived(Boolean(page.data.signedIn));
	const onTry = $derived(page.url.pathname.startsWith('/try'));
</script>

<header class="top">
	<a href="/" class="brand">
		<img src={logo} alt="Crestview Presbyterian Church" width="167" height="40" />
		<span class="team">Media Team</span>
	</a>

	<nav aria-label="Hub" class="links">
		{#each navItems as item (item.href)}
			{@const on = isCurrent(item.href)}
			<a
				href={item.href}
				class="link"
				class:on
				class:home={item.href === '/'}
				aria-current={on ? 'page' : undefined}
			>
				{item.label}
				{#if on}<span class="mark" aria-hidden="true"></span>{/if}
			</a>
		{/each}
	</nav>

	<div class="end">
		{#if signedIn}
			<a href="/my" class="mine"><Icon name="calendar" size={20} />My Sundays</a>
		{:else}
			<a href="/team" class="link" class:on={isCurrent('/team') || isCurrent('/sign-in')}>
				For the team
			</a>
		{/if}
		{#if !onTry}
			<a href={tryHref} class="cta">
				Try a Sunday<Icon name="arrow-right" size={20} stroke={2.2} />
			</a>
		{/if}
	</div>
</header>

<style>
	.top {
		position: sticky;
		top: 0;
		z-index: 20;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--top-h);
		padding: 0 var(--public-pad);
		background: var(--chrome);
		color: #ffffff;
		view-transition-name: topnav;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		color: #ffffff;
		text-decoration: none;
		flex-shrink: 0;
	}
	.brand img {
		display: block;
		height: 40px;
		width: auto;
	}
	/* "Media Team" beside the logo only once the bar has room (from 1400px); before that the
	   four places, "For the team" and the button need all the width (they overlapped at
	   about 1024 to 1200px). */
	.team {
		display: none;
		padding-left: var(--s-3);
		border-left: 1px solid var(--side-line);
		font-size: var(--t-sm);
		font-weight: 600;
		line-height: 1.2;
		color: var(--side-ink);
		white-space: nowrap;
	}
	.links {
		display: flex;
		align-items: stretch;
		gap: var(--s-1);
		margin-right: auto;
		min-width: 0;
	}
	.link {
		position: relative;
		display: flex;
		align-items: center;
		min-height: var(--top-h);
		padding: 0 var(--s-2);
		color: var(--side-ink);
		font-size: var(--t-base);
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
		transition: color var(--dur-1) var(--press);
	}
	.link:hover,
	.link.on {
		color: var(--side-ink-strong);
	}
	.link.on {
		font-weight: 700;
	}
	/* The active marker: a sky bar under the word (shape, not only colour). One named
	   element, so it glides to the new item on page change. */
	.mark {
		position: absolute;
		left: var(--s-2);
		right: var(--s-2);
		bottom: 14px;
		height: 3px;
		border-radius: 3px;
		background: var(--side-mark);
		view-transition-name: top-indicator;
	}
	/* The brand is the way home while the bar is tight. */
	.home {
		display: none;
	}
	.end {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		flex-shrink: 0;
	}
	.mine,
	.cta {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		font-size: var(--t-base);
		font-weight: 700;
		text-decoration: none;
		white-space: nowrap;
		transition:
			background-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.mine {
		color: #ffffff;
		box-shadow: inset 0 0 0 2px var(--side-mark);
	}
	.mine:hover {
		background: var(--side-hover);
	}
	.cta {
		background: #ffffff;
		color: #032868;
	}
	.cta:hover {
		background: #e7edf7;
	}
	.cta:active,
	.mine:active {
		transform: scale(0.97);
	}
	.cta :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		.cta:hover :global(svg) {
			transform: translateX(3px);
		}
	}
	a:focus-visible {
		outline: 3px solid #ffffff;
		outline-offset: 3px;
	}
	.link:focus-visible {
		outline-offset: -6px;
	}
	@media (min-width: 1240px) {
		.home {
			display: flex;
		}
	}
	@media (min-width: 1400px) {
		.top {
			gap: var(--s-6);
		}
		.team {
			display: block;
		}
		.links {
			gap: var(--s-2);
		}
		.link {
			padding: 0 var(--s-4);
		}
		.mark {
			left: var(--s-4);
			right: var(--s-4);
		}
		.mine,
		.cta {
			padding: 0 var(--s-5);
		}
	}
</style>
