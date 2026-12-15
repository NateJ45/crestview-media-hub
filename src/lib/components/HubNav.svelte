<script lang="ts">
	// The phone bar of the signed-in areas (calmer hub step 6, docs/DESIGN.md "Main places"): the
	// SAME places as the sidebar (src/lib/main-nav.ts), nothing else: Home, Schedule, Team, Learn,
	// and Needs you with its count for a leader. There is no "More" sheet: help, my details,
	// settings, the studio credit, appearance and sign out are in the person menu (AccountMenu), and
	// search, chat and alerts are corner icons (TopRail). The public pages have the Dock instead.
	// It measures itself into `--tabbar-h` (without the safe area), which every fixed thing at the
	// bottom of a phone stands on (`--above-bar`, app.css).
	import { navigating, page } from '$app/state';
	import type { AdminFlags } from '#lib/admin-nav.js';
	import { mainPlaces, placeOn } from '#lib/main-nav.js';
	import Icon from './Icon.svelte';
	import { navTour } from '#lib/tours/nav-keys.js';
	import { preloadData, shownPath } from '#lib/nav-pending.js';
	import { frameValue } from '#lib/frame-stream.svelte.js';

	let {
		counts
	}: {
		/** Quiet count on Needs you. Left out, it is read from layout data `navCounts`. */
		counts?: { today?: number };
	} = $props();

	const roles = $derived(page.data.myRoles);
	const flags = $derived((page.data as { adminFlags?: AdminFlags }).adminFlags);
	// The pressed item is current at once, while its page is still on its way (nav-pending.ts).
	const path = $derived(
		shownPath(page.url.pathname, navigating.to?.url.pathname).replace(/\/+$/, '') || '/'
	);
	const places = $derived(mainPlaces(roles, flags));
	// Things waiting on a leader: a quiet number on Needs you, never red.
	const today = $derived(
		Math.max(
			0,
			Number(
				counts?.today ??
					frameValue<{ today?: number }>(page.data, 'navCounts')?.today ??
					frameValue<{ needs?: number | null }>(page.data, 'rail')?.needs ??
					0
			)
		)
	);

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
</script>

<nav aria-label="Places" data-sveltekit-preload-code="viewport" class="bar" bind:this={nav}>
	<div class="inner">
		{#each places as p (p.id)}
			{@const on = placeOn(roles, p, path)}
			<a
				href={p.href}
				class="tap item"
				class:on
				aria-current={on ? 'page' : undefined}
				data-tour={navTour(p.href) ?? p.tour}
				data-sveltekit-preload-data={preloadData(p.href)}
			>
				<span class="icon">
					<Icon name={p.icon} />
					{#if p.id === 'needs' && today > 0}
						<span class="num" aria-hidden="true">{today > 99 ? '99+' : today}</span>
					{/if}
				</span>
				<span class="lbl">
					{p.label}{#if p.id === 'needs' && today > 0}<span class="visually-hidden">
							, {today} waiting
						</span>{/if}
				</span>
			</a>
		{/each}
	</div>
</nav>

<style>
	/* Things waiting on a leader, on the Needs you place: a quiet number, never red. */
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
	/* One row whatever the count: four places, or five with a leader's Needs you (main-nav.ts). */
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
		font-weight: var(--w-regular);
		min-width: 0;
	}
	/* A label is never cut: when it does not fit one line (a long word, Large text) it takes a second. */
	.lbl {
		max-width: 100%;
		padding: 0 var(--s-h);
		white-space: normal;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}
	/* Five places on the narrowest phone (320): the side padding goes so "Needs you" keeps one line. */
	@media (max-width: 479.98px) {
		.bar {
			padding-inline: 0;
		}
		.lbl {
			padding-inline: 0;
		}
	}
	.item.on {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.icon {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 56px;
		height: 32px;
		transition: transform var(--dur-1) var(--press);
	}
	.item:active .icon {
		transform: scale(0.92);
	}
</style>
