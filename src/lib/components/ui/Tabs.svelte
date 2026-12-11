<script lang="ts">
	// View tabs: one row of plain links, each a view of the same thing (Schedule, Draft rota,
	// Worship documents). Not a menu: the page's own navigation stays in the sidebar. The
	// active tab has an underline that glides to the next one on navigation (one named
	// element, so a reduced-motion visitor just sees it appear). The row never wraps: on a
	// narrow screen it scrolls sideways, with a fade at the edge that has more behind it,
	// and the active tab is brought into view. Every tab is a link, so nothing is swipe-only.
	// A chevron button sits on each edge that has more (a pointer and touch aid: the tabs
	// themselves are the keyboard route, so Tab skips the chevrons).
	// `phone="chips"`: below 1024px the same items show as a `ChipRow kind="views"` instead of
	// the underline row. Opt in, page by page (DESIGN.md "Phone kit", "Chips and views").
	// `overflow`: views that do not fit the row go behind one "More" menu at its end (a `Menu`: arrow
	// keys, Esc, a Sheet of 48px rows on touch). It is lit, and names the page, when `current` is one
	// of them, so a strip never shows nothing selected. DESIGN.md "Frame", "Leader tabs".
	import { onMount } from 'svelte';
	import { navigating, page } from '$app/state';
	import { slideMark } from '#lib/motion.js';
	import { shownTab } from '#lib/nav-pending.js';
	import Icon from '../Icon.svelte';
	import Menu from './Menu.svelte';
	import { sem as lookup, semKeyForPath } from '#lib/semantics.js';
	import Chip from './Chip.svelte';
	import ChipRow from './ChipRow.svelte';

	let {
		items: given,
		current: own,
		label = 'Views',
		tour,
		stay = false,
		phone = 'underline',
		overflow: extra = []
	}: {
		/** Views behind a "More" menu at the end of the row. */
		overflow?: { href: string; label: string }[];
		/** Below 1024px: the underline row (default) or a row of view chips. */
		phone?: 'underline' | 'chips';
		/** Views of one page (?mode=): keep the scroll place and replace the history entry. */
		stay?: boolean;
		/** A `data-tour` key for the whole row; an item may carry its own `tour`. */
		tour?: string;
		/** `sem`: a key in #lib/semantics.ts; default, the entry for the tab's own page. */
		items: { href: string; label: string; sem?: string; name?: string; tour?: string }[];
		/** The href of the active tab. */
		current: string;
		/** Accessible name of the navigation. */
		label?: string;
	} = $props();

	// Five tabs at most (DESIGN.md "Leader tabs and More"): any view past the fifth joins the
	// "More" menu, so no caller can draw a sixth.
	const MAX_TABS = 5;
	const items = $derived(given.slice(0, MAX_TABS));
	const overflow = $derived([...given.slice(MAX_TABS), ...extra]);
	// The pressed tab is current at once, while its view is still on its way (nav-pending.ts).
	const current = $derived(
		shownTab(
			[...given, ...extra].map((i) => i.href),
			own,
			page.url,
			navigating.to?.url
		)
	);
	const overflowOn = $derived(overflow.find((o) => o.href === current));
	// Below 640px a row of more than three views cannot fit, and a scrolling row cuts a label in
	// half. So it folds (CSS only, no flash): the current tab stays in the row and every other
	// view sits in one "More" menu at its end. Views of one page (`stay`) are short and keep
	// the row.
	const foldable = $derived(!stay && items.length + (overflow.length ? 1 : 0) > 3);
	const folded = $derived([...items, ...overflow].filter((i) => i.href !== current));
	let scroller = $state<HTMLElement>();
	let slot = $state<HTMLElement>();
	let menuW = $state(0);
	let more = $state({ left: false, right: false });

	function measure() {
		menuW = slot?.offsetWidth ?? 0;
		if (!scroller) return;
		const max = scroller.scrollWidth - scroller.clientWidth;
		more = { left: scroller.scrollLeft > 2, right: scroller.scrollLeft < max - 2 };
	}

	// Bring the active tab into view inside the row only (never scrolls the page).
	function reveal() {
		const el = scroller?.querySelector<HTMLElement>('[aria-current="page"]');
		if (!scroller || !el) return;
		const pad = 32;
		if (el.offsetLeft < scroller.scrollLeft + pad) {
			scroller.scrollLeft = Math.max(0, el.offsetLeft - pad);
		} else if (el.offsetLeft + el.offsetWidth > scroller.scrollLeft + scroller.clientWidth - pad) {
			scroller.scrollLeft = el.offsetLeft + el.offsetWidth - scroller.clientWidth + pad;
		}
		measure();
	}

	// Views of one page (?tab=) share a path: only give them icons when asked, so three tabs
	// never wear the same one.
	const keys = $derived.by(() => {
		const paths = items.map((i) => i.href.split('?')[0]);
		return items.map((i, n) => {
			if (i.sem) return i.sem;
			return paths.indexOf(paths[n]) === paths.lastIndexOf(paths[n]) ? semKeyForPath(i.href) : null;
		});
	});

	// Move the row by most of its width (never the page).
	function nudge(dir: -1 | 1) {
		if (!scroller) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		scroller.scrollBy({
			left: dir * Math.max(120, scroller.clientWidth - 96),
			behavior: calm ? 'auto' : 'smooth'
		});
	}

	onMount(() => {
		reveal();
		// The row's own box does not change when its tabs grow (web fonts arriving, a label
		// changing), so watch the tabs too and measure again once fonts are in: otherwise a row
		// measured too early never shows that it scrolls.
		const ro = new ResizeObserver(measure);
		if (scroller) {
			ro.observe(scroller);
			for (const t of scroller.children) ro.observe(t);
		}
		if (slot) ro.observe(slot);
		void document.fonts?.ready.then(reveal);
		return () => ro.disconnect();
	});

	$effect(() => {
		void current;
		reveal();
	});
</script>

{#if phone === 'chips'}
	<div class="as-chips">
		<ChipRow kind="views" {label} {tour}>
			{#each given as item (item.href)}
				<Chip
					href={item.href}
					label={item.label}
					selected={item.href === current}
					replace={stay}
					tour={item.tour}
				/>
			{/each}
		</ChipRow>
	</div>
{/if}
<nav
	aria-label={label}
	data-sveltekit-preload-code="viewport"
	class="tabs"
	use:slideMark={{ key: current, mark: '.tab .mark', glide: !!navigating.to }}
	class:wide-only={phone === 'chips'}
	class:more-left={more.left}
	class:more-right={more.right}
	class:has-menu={overflow.length > 0}
	class:foldable
	data-tour={tour}
	style:--menu-w="{menuW}px"
>
	<div class="row" bind:this={scroller} onscroll={measure}>
		{#each items as item, n (item.href)}
			{@const on = item.href === current}
			{@const k = keys[n]}
			<a
				href={item.href}
				class="tab press"
				class:on
				aria-current={on ? 'page' : undefined}
				aria-label={item.name}
				data-vt-tab
				data-tour={item.tour}
				data-sveltekit-reset={stay ? 'false' : undefined}
				data-sveltekit-replacestate={stay ? '' : undefined}
			>
				{#if k}<span class="ti" data-hue={lookup(k).hue} aria-hidden="true">
						<Icon name={lookup(k).icon} size={17} />
					</span>{/if}
				{item.label}
				{#if on}<span class="mark" aria-hidden="true"></span>{/if}
			</a>
		{/each}
	</div>
	{#if overflow.length}
		<div class="menu-slot wide" class:on={!!overflowOn} bind:this={slot}>
			<Menu
				label="More"
				value={overflowOn?.label}
				items={overflow.map((o) => ({
					label: o.label,
					href: o.href,
					selected: o.href === current
				}))}
			/>
			{#if overflowOn}<span class="mark" aria-hidden="true"></span>{/if}
		</div>
	{/if}
	{#if foldable}
		<div class="menu-slot narrow" class:on={!!overflowOn}>
			<Menu
				label="More"
				value={overflowOn?.label}
				items={folded.map((o) => ({ label: o.label, href: o.href }))}
			/>
			{#if overflowOn}<span class="mark" aria-hidden="true"></span>{/if}
		</div>
	{/if}
	{#if more.left}
		<button
			type="button"
			class="nudge left"
			tabindex="-1"
			aria-hidden="true"
			onclick={() => nudge(-1)}
		>
			<Icon name="chevron" size={18} stroke={2.4} />
		</button>
	{/if}
	{#if more.right}
		<button
			type="button"
			class="nudge right"
			tabindex="-1"
			aria-hidden="true"
			onclick={() => nudge(1)}
		>
			<Icon name="chevron" size={18} stroke={2.4} />
		</button>
	{/if}
</nav>

<style>
	/* phone="chips": chips below 1024px, the underline row from there. */
	.as-chips {
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.as-chips {
			display: none;
		}
	}
	@media (max-width: 1023.98px) {
		/* Also beats the folded row below (`.tabs.foldable`), or a phone shows chips AND the fold. */
		.tabs.wide-only,
		.tabs.wide-only.foldable {
			display: none;
		}
	}
	.tabs {
		position: relative;
		min-width: 0;
		border-bottom: 1px solid var(--ln);
	}
	.tabs.has-menu {
		display: flex;
		align-items: stretch;
	}
	.tabs.has-menu .row {
		flex: 1 1 auto;
		min-width: 0;
	}
	/* The "More" menu closes the row: always visible, outside the scrolling part. */
	.menu-slot {
		position: relative;
		flex: none;
		display: flex;
		align-items: center;
		padding: 0 var(--s-1);
	}
	.menu-slot.on {
		color: var(--acc);
	}
	/* The folded row (see `foldable`): one tab and the menu of the rest, below 640px only. */
	.menu-slot.narrow {
		display: none;
	}
	@media (max-width: 639.98px) {
		.tabs.foldable {
			display: flex;
			align-items: stretch;
			justify-content: space-between;
		}
		.tabs.foldable .row {
			flex: 1 1 auto;
			min-width: 0;
			mask-image: none;
		}
		.tabs.foldable .tab:not(.on),
		.tabs.foldable .menu-slot.wide,
		.tabs.foldable .nudge {
			display: none;
		}
		.tabs.foldable .menu-slot.narrow {
			display: flex;
		}
	}
	.row {
		display: flex;
		gap: var(--s-1);
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
	}
	.row::-webkit-scrollbar {
		display: none;
	}
	/* The edge with more tabs behind it fades out: a visible hint that the row scrolls. */
	.tabs.more-right .row {
		mask-image: linear-gradient(to right, #000 calc(100% - 40px), transparent);
	}
	.tabs.more-left .row {
		mask-image: linear-gradient(to left, #000 calc(100% - 40px), transparent);
	}
	.tabs.more-left.more-right .row {
		mask-image: linear-gradient(
			to right,
			transparent,
			#000 40px,
			#000 calc(100% - 40px),
			transparent
		);
	}
	.tab {
		position: relative;
		flex: none;
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		gap: var(--s-2);
		padding: 0 var(--s-4);
		color: var(--ink2);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		text-decoration: none;
		white-space: nowrap;
		transition: color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.tab:hover:not(.on) {
			color: var(--ink);
			background: var(--sf2);
		}
	}
	.tab:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
		border-radius: var(--r-sm);
	}
	.ti {
		display: inline-flex;
		color: var(--hue);
	}
	.tab.on {
		color: var(--acc);
		font-weight: var(--w-bold);
	}
	/* The underline sits on the row's hairline. */
	.mark {
		position: absolute;
		left: var(--s-3);
		right: var(--s-3);
		bottom: -1px;
		height: 3px;
		border-radius: var(--r-hair) var(--r-hair) 0 0;
		background: var(--acc);
		view-transition-name: view-tab;
		pointer-events: none;
	}
	/* The edge buttons sit on the faded edge, page colour behind them, so a cut tab reads as more. */
	.nudge {
		position: absolute;
		/* 44px tall: the row is 43px under its 1px rule, so reach up by one. */
		top: -1px;
		bottom: 1px;
		z-index: 1;
		display: flex;
		align-items: center;
		width: var(--tap);
		padding: 0;
		border: 0;
		color: var(--ink2);
		cursor: pointer;
	}
	.nudge.right {
		right: var(--menu-w, 0px);
		justify-content: flex-end;
		background: linear-gradient(to right, transparent, var(--bg) 50%);
	}
	.nudge.left {
		left: 0;
		justify-content: flex-start;
		background: linear-gradient(to left, transparent, var(--bg) 50%);
	}
	.nudge.left :global(svg) {
		transform: rotate(180deg);
	}
	.nudge:hover {
		color: var(--acc);
	}
	@media (prefers-reduced-motion: reduce) {
		.tab {
			transition: none;
		}
	}
</style>
