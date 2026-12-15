<script lang="ts">
	import { contextMenu, linkMenu } from '#lib/components/ui/context-menu.svelte.js';
	// Wide-screen navigation of the signed-in areas (calmer hub step 6, docs/DESIGN.md "Main
	// places"): the brand, the person's places (Home, Schedule, Team, Learn, and Needs you for a
	// leader: src/lib/main-nav.ts, the same list the phone bar draws) and the pinned foot (help,
	// my details, settings, one progress card, the studio credit). No workspace switcher and no
	// folded groups: which team a page is about is the Team page's tab. Search, chat, alerts and the
	// person's menu live in the top rail (TopRail).
	import { navigating, page } from '$app/state';
	import Icon from './Icon.svelte';
	import Logo from './site/Logo.svelte';
	import { navTour } from '#lib/tours/nav-keys.js';
	import { footLinks, mainPlaces, placeOn } from '#lib/main-nav.js';
	import type { AdminFlags } from '#lib/admin-nav.js';
	import { hubHome } from '#lib/hub-home.js';
	import { sem, semKeyForPath } from '#lib/semantics.js';
	import { sideCardHidden, type SideCard } from '#lib/side-card.js';
	import { frameValue } from '#lib/frame-stream.svelte.js';
	import StudioCredit from './StudioCredit.svelte';
	import { slideMark } from '#lib/motion.js';
	import { preloadData, shownPath } from '#lib/nav-pending.js';

	// The pressed item is current at once, while its page is still on its way (nav-pending.ts).
	const path = $derived(shownPath(page.url.pathname, navigating.to?.url.pathname));
	const roles = $derived(page.data.myRoles);
	const flags = $derived((page.data as { adminFlags?: AdminFlags }).adminFlags);
	const places = $derived(mainPlaces(roles, flags));
	const foot = $derived(footLinks(roles));
	// Things waiting on a leader (the rail's Needs you count): a quiet number on Needs you.
	const needsCount = $derived.by(() =>
		Number(
			frameValue<{ today?: number }>(page.data, 'navCounts')?.today ??
				frameValue<{ needs?: number | null }>(page.data, 'rail')?.needs ??
				0
		)
	);
	// The one card (team layout data `sideCard`), away from the page that already shows it.
	const card = $derived.by(() => {
		// Streamed: no card until it arrives (the foot keeps its place; DESIGN.md "Sidebar card").
		const c = frameValue<SideCard | null>(page.data, 'sideCard') ?? null;
		return c && !sideCardHidden(c, path) ? c : null;
	});
	const footOn = (href: string) => path === href.split('?')[0];
	const entryFor = (href: string) => sem(semKeyForPath(href) ?? 'fallback');
</script>

<aside
	class="side"
	use:slideMark={{ key: path, mark: '.mark', glide: !!navigating.to }}
	data-tour-chrome
	data-quiet-chrome
>
	<a
		href={hubHome(roles, path)}
		class="brand"
		aria-label="Crestview Media &amp; Worship, hub home"
		data-launch-target
	>
		<Logo height={44} />
	</a>

	<nav data-sveltekit-preload-code="viewport" aria-label="Places" class="groups">
		<ul>
			{#each places as p (p.id)}
				{@const on = placeOn(roles, p, path)}
				<li>
					<a
						href={p.href}
						class="link press"
						class:on
						aria-current={on ? 'page' : undefined}
						data-tour={navTour(p.href) ?? p.tour}
						data-sveltekit-preload-data={preloadData(p.href)}
						use:contextMenu={() => linkMenu(p.label, p.href)}
					>
						{#if on}<span class="mark" aria-hidden="true"></span>{/if}<span class="ni">
							<Icon name={p.icon} size={18} />
						</span>{p.label}{#if p.id === 'needs' && needsCount > 0}<span class="count">
								{needsCount}<span class="visually-hidden"> waiting</span>
							</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
	</nav>

	<div class="foot">
		{#if card}
			{@const e = sem(card.kind === 'setup' ? 'get-set-up' : 'path')}
			<a href={card.href} class="card press" data-hue={e.hue}>
				<span class="c-head">
					<span class="ni"><Icon name={e.icon} size={18} /></span>
					<span class="c-title">
						{card.kind === 'setup' ? 'Get set up' : `${card.label} path`}
					</span>
					<span class="c-fig">{card.done} of {card.total}</span>
				</span>
				<span class="c-meta">
					{card.kind === 'setup' ? 'Your first steps in the hub' : `Next: ${card.title}`}
				</span>
				<span class="c-bar" aria-hidden="true">
					<span class="c-fill" style="--p: {card.done / card.total}"></span>
				</span>
			</a>
		{/if}
		{#if foot.length}
			<nav aria-label="Help and settings" data-sveltekit-preload-code="viewport">
				<ul>
					{#each foot as item (item.href)}
						{@const on = footOn(item.href)}
						{@const e = entryFor(item.href)}
						<li>
							<a
								href={item.href}
								class="link press"
								class:on
								aria-current={on ? 'page' : undefined}
								data-tour={navTour(item.href)}
								use:contextMenu={() => linkMenu(item.label, item.href)}
							>
								{#if on}<span class="mark" aria-hidden="true"></span>{/if}<span class="ni">
									<Icon name={e.icon} size={18} />
								</span>{item.label}
							</a>
						</li>
					{/each}
				</ul>
			</nav>
		{/if}
		<div class="made"><StudioCredit tone="side" /></div>
	</div>
</aside>

<style>
	.side {
		position: sticky;
		top: 0;
		height: 100dvh;
		background: var(--chrome);
		color: var(--side-ink-strong);
		border-right: 1px solid var(--side-line);
		display: flex;
		flex-direction: column;
		padding: var(--s-5) var(--s-3) var(--s-4);
		gap: clamp(var(--s-3), 3vh, var(--s-8));
		view-transition-name: sidebar;
	}
	.brand {
		display: flex;
		flex-direction: column;
		gap: var(--s-1h);
		padding: var(--s-1) var(--s-3);
		color: var(--side-ink-strong);
		text-decoration: none;
	}
	/* The places take the spare height; a very short window scrolls them. */
	.groups {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		scrollbar-width: thin;
		scrollbar-color: var(--side-line) transparent;
		margin: 0 calc(var(--s-3) * -1);
		padding: var(--s-1) var(--s-3);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
	}
	.link {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--side-row);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		color: var(--side-ink);
		font-size: var(--t-base);
		font-weight: var(--w-regular);
		text-decoration: none;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	.link:hover {
		background: var(--side-hover);
		color: var(--side-ink-strong);
	}
	/* The lit row keeps its weight (its colour and the mark beside it say where you are), so a
	   long label never grows and wraps when it lights ("Something's wrong?"). */
	.link.on {
		color: var(--side-mark);
	}
	/* A plain icon beside its word: no tile, no hue (DESIGN.md "Frame"). */
	.ni {
		flex: none;
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		margin-left: calc(var(--s-1) * -1);
		color: var(--side-label);
	}
	.link.on .ni {
		color: var(--side-mark);
	}
	/* Needs you: a number in a pill at the row's end (never colour alone). */
	.count {
		margin-left: auto;
		min-width: 24px;
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--side-count);
		color: var(--side-count-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: 22px; /* raw-ok: line box equals the 22px count badge height */
		text-align: center;
	}
	/* The selected item: a soft blue pill, and the weight says it too (not colour alone). It is
	   one named element, so it glides to the new item on page change. */
	.mark {
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: var(--side-on);
		view-transition-name: side-indicator;
		pointer-events: none;
	}
	a:focus-visible {
		outline: 3px solid var(--side-focus);
		outline-offset: 3px;
	}
	.link:focus-visible {
		outline-offset: -3px;
	}
	/* The pinned foot: the person's own utilities and one card, under a hairline, never
	   scrolling away. */
	.foot {
		flex: none;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding-top: var(--s-3);
		border-top: 1px solid var(--side-line);
	}
	/* One progress card: own numbers, a word and a figure beside the bar, never red. */
	.card {
		display: flex;
		flex-direction: column;
		gap: var(--s-1h);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--side-line);
		color: var(--side-ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.card:hover {
		background: var(--side-hover);
	}
	.card:focus-visible {
		outline-offset: -3px;
	}
	.c-head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.c-title {
		flex: 1;
		min-width: 0;
		color: var(--side-ink-strong);
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.c-fig {
		flex: none;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
		color: var(--side-ink);
	}
	.c-meta {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.c-bar {
		display: block;
		height: 6px;
		border-radius: var(--r-pill);
		background: var(--side-line);
		overflow: hidden;
	}
	.c-fill {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--side-mark);
		transform: scaleX(var(--p));
		transform-origin: left;
		transition: transform var(--dur-3) var(--press);
	}
	@media (prefers-reduced-motion: reduce) {
		.c-fill {
			transition: none;
		}
	}
	/* The maker's credit. */
	.made {
		padding: 0 var(--s-3);
	}
	/* Short windows: the card and the credit step aside so the places and the utilities stay. */
	@media (max-height: 760px) {
		.card,
		.made {
			display: none;
		}
		.foot {
			gap: var(--s-2);
			padding-top: var(--s-2);
		}
	}
	@media (max-height: 960px) {
		.side {
			padding-top: var(--s-4);
			gap: var(--s-3);
		}
	}
</style>
