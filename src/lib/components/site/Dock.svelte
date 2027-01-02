<script lang="ts">
	// The public navigation, at every width: one quiet frosted navy bar floating at the bottom
	// of the screen (the tick-mark ruler and its caption strip were dropped 2026-11-29). It holds
	// the sections of the page it is on (hub.ts `pageDocks`, 2026-12-03: home's on home, Creative's
	// on /creative and so on, each ending in that page's Join) and "Menu", which holds the other
	// pages (Home first when away from home; the wordmark also goes home). On a phone, items have an icon over a short label.
	// At most ONE item is marked (none at the very top): the section in view (a section with no item of its own
	// belongs to a neighbour, `dockOwner`), and the lighter pill glides between items (a named
	// view transition element, like the team tab bar). On a mouse, a link swipes: two panels
	// rise behind it and the label rolls over. "Join" is the one filled item (white pill, navy
	// text): once the visitor is past the hero and until the page's Join section is on screen.
	// The bar makes way for the sign-up form: it steps aside while the form is under it, and while
	// anything in the form has focus. A page with no sections of its own (sign in, /try, privacy,
	// errors) has no bar at all: its Menu is a button in the top corner (TopLine), and the panel
	// drops from there. See docs/DESIGN.md "Public shell".
	//
	// The Menu (2026-11-30): the pill GROWS into a rounded panel instead of a full-screen takeover.
	// The panel is a native modal <dialog> (Esc, focus trap, focus back to Menu) holding the other
	// pages, the corner actions and a copy of the Dock's own row, whose Menu turns into "Close".
	// The morph is a clip-path from the pill's rectangle to the panel's; the page behind dims and
	// blurs (::backdrop, a click closes). While it is up the real pill is hidden under it.
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import ThemeChoice from '#lib/components/ThemeChoice.svelte';
	import TextSizeChoice from '#lib/components/TextSizeChoice.svelte';
	import { dockFor, homePage, morePages } from '#lib/content/hub.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import { photos, photoSrc, photoSrcset } from '#lib/content/photos.js';
	import { tryHref } from '#lib/content/involved.js';
	import { currentSection, dockOwner, formUnderDock, isCurrent, pagePath } from './helpers.js';

	let { menuOpen = $bindable(false), back = null }: { menuOpen?: boolean; back?: string | null } =
		$props();

	let dialog = $state<HTMLDialogElement>();
	let panel = $state<HTMLDivElement>();
	let navEl = $state<HTMLElement>();
	let menuBtn = $state<HTMLButtonElement>();
	/** The panel is up: the real pill is hidden beneath it. */
	let shown = $state(false);
	let busy = false;
	const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const MORPH = { duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' };

	/**
	 * The Menu control's rectangle as a clip-path inside the panel: the Dock's pill (both end at the
	 * same bottom edge), or the corner button on a page with no Dock.
	 */
	function pillClip(): string {
		const p = panel!.getBoundingClientRect();
		if (!navEl) {
			const c = document.querySelector('[data-menu-button]')?.getBoundingClientRect();
			if (!c) return 'inset(0px 0px 100% 0px round 28px)';
			const gap = [c.top - p.top, p.right - c.right, p.bottom - c.bottom, c.left - p.left];
			return `inset(${gap.map((v) => `${Math.max(0, v)}px`).join(' ')} round 28px)`;
		}
		const n = navEl.getBoundingClientRect();
		const top = Math.max(0, p.height - n.height);
		const left = Math.max(0, n.left - p.left);
		const right = Math.max(0, p.right - n.right);
		return `inset(${top}px ${right}px 0px ${left}px round 28px)`;
	}
	// A modal <dialog> does not stop the page behind it scrolling, so hold the root still while the
	// menu is open and give it back on close (or if the Dock goes away mid-open).
	let rootOverflow: string | null = null;
	function lockScroll() {
		if (rootOverflow !== null) return;
		const el = document.documentElement;
		rootOverflow = el.style.overflow;
		el.style.overflow = 'hidden';
	}
	function unlockScroll() {
		if (rootOverflow === null) return;
		document.documentElement.style.overflow = rootOverflow;
		rootOverflow = null;
	}
	$effect(() => unlockScroll);
	function openPanel() {
		if (!dialog || !panel) return;
		shown = true;
		lockScroll();
		// The close animation holds its last frame (the pill's shape) so nothing flashes before the
		// dialog closes. Left in place it would keep the panel clipped to the pill on every later
		// open, so drop any animation still on the panel first.
		for (const a of panel.getAnimations()) a.cancel();
		dialog.showModal();
		if (!reduced()) {
			panel.animate(
				[{ clipPath: pillClip() }, { clipPath: 'inset(0px 0px 0px 0px round 28px)' }],
				MORPH
			);
		}
	}
	async function closePanel() {
		if (!dialog || !panel || busy) return;
		busy = true;
		if (!reduced()) {
			const a = panel.animate(
				[{ clipPath: 'inset(0px 0px 0px 0px round 28px)' }, { clipPath: pillClip() }],
				{ duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }
			);
			await a.finished.catch(() => {});
		}
		shown = false;
		await tick();
		dialog.close();
		for (const a of panel.getAnimations()) a.cancel();
		unlockScroll();
		menuBtn?.focus();
		busy = false;
	}
	$effect(() => {
		if (!dialog) return;
		if (menuOpen && !dialog.open) openPanel();
		else if (!menuOpen && dialog.open) void closePanel();
	});
	afterNavigate(() => {
		menuOpen = false;
	});
	// A plain click on any link closes the menu (a modified click opens elsewhere, so it stays);
	// a click on the dimmed page (the dialog's own box) closes it too.
	function ondialogclick(e: MouseEvent) {
		if (e.target === dialog) {
			menuOpen = false;
			return;
		}
		const a = (e.target as Element).closest('a');
		if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
		menuOpen = false;
	}

	// The marked pill slides from the item it leaves to the one it lands on as the visitor
	// scrolls (a FLIP: the new pill starts over the old one's box and settles, 240ms, springy).
	// Scrolling starts no view transition, so this is how the glide happens on home; during a
	// page change the view transition already moves `dock-indicator`, so this stands aside.
	// A pill with nothing to slide from fades in. Reduced motion: it just appears. The old box is
	// read in `measure`, just before the section changes (by `destroy` it is already gone).
	let lastPill: { rect: DOMRect; at: number } | null = null;
	function glide(node: HTMLElement) {
		queueMicrotask(() => {
			const from = lastPill && performance.now() - lastPill.at < 120 ? lastPill.rect : null;
			if (reduced() || !node.isConnected || typeof node.animate !== 'function') return;
			let inVt = false;
			try {
				inVt = document.documentElement.matches(':active-view-transition');
			} catch {
				/* older browsers: no such selector */
			}
			if (inVt) return;
			const to = node.getBoundingClientRect();
			if (!from || !to.width) {
				node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
				return;
			}
			const dx = from.left - to.left;
			const sx = from.width / to.width;
			node.animate(
				[
					{ transform: `translateX(${dx}px) scaleX(${sx})`, transformOrigin: 'left center' },
					{ transform: 'none', transformOrigin: 'left center' }
				],
				{ duration: 240, easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)' }
			);
		});
	}

	// A preview wears the dock of the page it is drawing.
	const path = $derived(pagePath(page.url.pathname));

	// Each Menu page gets a small picture beside its name (Round 2, after the catalogue's
	// kinfolk full-screen menu). Approved photos only, through resolvePhoto: the library copy when
	// the page loaded one, else the built-in fallback; a photo taken off the public list draws the
	// navy panel instead. Decorative (alt ""): the name says where the link goes, and the job
	// photos show worship, never the team at work, so they are never captioned.
	const MENU_PHOTO: Record<string, string> = {
		'/': photos.hero.stem,
		'/av': photos.sound.stem,
		'/creative': 'life-vbs-19',
		'/watch': photos.stream.stem,
		'/learn': photos.pp.stem,
		'/worship': 'creative-lowlight-band'
	};
	const menuPhoto = (href: string) =>
		MENU_PHOTO[href]
			? resolvePhoto(`media:${MENU_PHOTO[href]}`, page.data.libraryPhotos)
			: undefined;
	// This page's Dock (hub.ts `pageDocks`): its items, and its block ids in page order to watch.
	const dock = $derived(dockFor(path));
	/** A page with no sections of its own (sign in, /try, privacy, errors): no bar, only the Menu. */
	const bare = $derived(!dock.items.length);
	let here = $state('');
	// Scrolled past the hero (some section is in view), and the page's Join section not yet.
	let pastHero = $state(false);
	let joinInView = $state(false);
	/** Join is the filled call to action between the hero and the page's own Join section. */
	const joinFilled = $derived(pastHero && !joinInView);
	/** Menu: home first when away from home (the Dock no longer leads there), then the other pages. */
	const menuPages = $derived(path === '/' ? morePages : [homePage, ...morePages]);

	// Out of the way of the sign-up form (2027-01-01): while it is under the bar (at 1280 by 800 the
	// bar lay over the name and email boxes), and while anything in it has focus (a phone's keyboard
	// would push the bar up over the field). Back once the form is past, or on blur.
	const FORM = '.pub-closing-band form';
	let inForm = $state(false);
	let overForm = $state(false);
	const away = $derived(inForm || overForm);
	const isInForm = (t: EventTarget | null) => t instanceof Element && !!t.closest(FORM);
	function onfocusin(e: FocusEvent) {
		if (isInForm(e.target)) inForm = true;
	}
	function onfocusout(e: FocusEvent) {
		if (!isInForm(e.relatedTarget)) inForm = false;
	}

	let frame = 0;
	function measure() {
		frame = 0;
		const tops = dock.sections.flatMap((id) => {
			const el = document.getElementById(id);
			return el ? [{ id, top: el.getBoundingClientRect().top }] : [];
		});
		const section = currentSection(tops, innerHeight);
		const owner = dockOwner(section, dock.owner);
		if (owner !== here) {
			const old = navEl?.querySelector('.pill');
			lastPill = old ? { rect: old.getBoundingClientRect(), at: performance.now() } : null;
		}
		here = owner;
		pastHero = section !== '';
		const join = tops.find((t) => t.id === 'join');
		joinInView = !!join && join.top < innerHeight * 0.75;
		// The bar only fades, so its box is where it rests even while it is away.
		const form = document.querySelector(FORM)?.getBoundingClientRect();
		overForm = !!navEl && formUnderDock(form, navEl.getBoundingClientRect().top);
	}
	function onscroll() {
		if (!frame) frame = requestAnimationFrame(measure);
	}
	onMount(() => {
		addEventListener('scroll', onscroll, { passive: true });
		document.addEventListener('focusin', onfocusin);
		document.addEventListener('focusout', onfocusout);
		measure();
		return () => {
			removeEventListener('scroll', onscroll);
			document.removeEventListener('focusin', onfocusin);
			document.removeEventListener('focusout', onfocusout);
			cancelAnimationFrame(frame);
		};
	});
	// A new page starts at the top: read the new sections once they are drawn.
	$effect(() => {
		void path;
		here = '';
		pastHero = false;
		joinInView = false;
		overForm = false;
		const t = setTimeout(() => {
			if (!frame) frame = requestAnimationFrame(measure);
		}, 300);
		return () => clearTimeout(t);
	});
</script>

{#snippet row(inPanel: boolean)}
	<ul>
		{#each dock.items as item (item.href)}
			{@const on = !!item.section && here === item.section}
			<li>
				<a
					href={item.href}
					class="item"
					class:fill={item.section === 'join' && joinFilled}
					aria-current={on ? (item.section ? 'location' : 'page') : undefined}
				>
					{#if on}{#if inPanel}<span class="pill" aria-hidden="true"></span>{:else}<span
								class="pill"
								aria-hidden="true"
								use:glide
							></span>{/if}{/if}
					<span class="sw s1" aria-hidden="true"></span>
					<span class="sw s2" aria-hidden="true"></span>
					<span class="ic"><Icon name={item.icon} size={22} /></span>
					<span class="lbl">
						<span class="t">{item.label}</span>
						<span class="t2" aria-hidden="true">{item.label}</span>
					</span>
				</a>
			</li>
		{/each}
		<li>
			{#if inPanel}
				<button type="button" class="item closer" onclick={() => (menuOpen = false)}>
					<span class="sw s1" aria-hidden="true"></span>
					<span class="sw s2" aria-hidden="true"></span>
					<span class="ic"><Icon name="close" size={22} /></span>
					<span class="lbl">
						<span class="t">Close</span>
						<span class="t2" aria-hidden="true">Close</span>
					</span>
				</button>
			{:else}
				<button
					type="button"
					class="item"
					bind:this={menuBtn}
					aria-haspopup="dialog"
					aria-expanded={menuOpen}
					onclick={() => (menuOpen = true)}
				>
					<span class="sw s1" aria-hidden="true"></span>
					<span class="sw s2" aria-hidden="true"></span>
					<span class="ic"><Icon name="menu" size={22} /></span>
					<span class="lbl">
						<span class="t">Menu</span>
						<span class="t2" aria-hidden="true">Menu</span>
					</span>
				</button>
			{/if}
		</li>
	</ul>
{/snippet}

{#if !bare}
	<nav
		class="dock"
		class:away
		class:under={shown}
		aria-label="Hub"
		inert={away || shown || undefined}
		bind:this={navEl}
	>
		{@render row(false)}
	</nav>
{/if}

<dialog
	bind:this={dialog}
	class="menu"
	aria-label="Menu"
	oncancel={(e) => {
		e.preventDefault();
		menuOpen = false;
	}}
	onclose={() => (menuOpen = false)}
	onclick={ondialogclick}
>
	<div class="panel" class:drop={bare} bind:this={panel}>
		<div class="scroll">
			<nav aria-label="More pages">
				<ul class="places">
					{#each menuPages as p, i (p.href)}
						{@const pic = menuPhoto(p.href)}
						<li class="rise" style:--i={i}>
							<a
								href={p.href}
								class="big"
								aria-current={isCurrent(path, p.href) ? 'page' : undefined}
							>
								<span class="thumb" aria-hidden="true">
									{#if pic}<img
											src={photoSrc(pic)}
											srcset={photoSrcset(pic)}
											sizes="96px"
											alt=""
											width={pic.width}
											height={pic.height}
											loading="lazy"
											decoding="async"
											style:object-position={pic.position}
										/>{/if}
								</span>
								<span class="words">
									<span class="bt">{p.label}</span>
									<span class="bd">{p.blurb}</span>
								</span>
							</a>
						</li>
					{/each}
				</ul>
			</nav>
			<div class="more rise" style:--i={menuPages.length}>
				<div class="acts">
					<!-- Never a button to the page it is opened on. -->
					{#if back || !isCurrent(path, '/sign-in')}
						<a href={back ?? '/sign-in'} class="signin">
							<Icon name={back ? 'arrow-left' : 'user'} size={20} />
							{back ? 'Back to the hub' : 'Team sign in'}
						</a>
					{/if}
					{#if path !== '/try'}
						<a href={tryHref} class="try pub-arrow-shift">
							<span>Try a Sunday</span><span class="end">
								<Icon name="arrow-right" size={18} stroke={2.2} />
							</span>
						</a>
					{/if}
				</div>
				<div class="choices"><ThemeChoice compact onDark /><TextSizeChoice compact onDark /></div>
			</div>
		</div>
		{#if bare}
			<div class="row">{@render row(true)}</div>
		{:else}
			<nav class="row" aria-label="Sections">{@render row(true)}</nav>
		{/if}
	</div>
</dialog>

<style>
	.dock {
		position: fixed;
		z-index: var(--z-dock);
		left: 0;
		right: 0;
		bottom: max(var(--s-3), env(safe-area-inset-bottom));
		margin-inline: auto;
		width: fit-content;
		max-width: calc(100% - 16px);
		padding: var(--s-1);
		border-radius: var(--r-pill);
		/* Prefixed line first: the build's CSS minifier keeps only the last of the pair. */
		-webkit-backdrop-filter: blur(16px) saturate(1.2);
		backdrop-filter: blur(16px) saturate(1.2);
		background: color-mix(in srgb, var(--chrome) 90%, transparent);
		box-shadow: 0 8px 22px -12px rgba(2, 16, 40, 0.5); /* raw-ok: one-off drop shadow tuned to this surface, no matching --elev step */
		/* Named on the blurred element itself, never a wrapper (DESIGN.md "Page transitions"). */
		view-transition-name: dock;
	}
	.dock.away {
		opacity: 0;
		pointer-events: none;
	}
	@media (prefers-reduced-motion: no-preference) {
		.dock {
			transition: opacity var(--dur-1) var(--press);
		}
	}
	ul {
		display: flex;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex: 1 1 0;
		min-width: 0;
	}
	.item {
		position: relative;
		isolation: isolate;
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--s-h);
		min-width: 3.5rem;
		min-height: 48px;
		padding: var(--s-1) var(--s-1h);
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--side-ink);
		font: inherit;
		font-size: var(--tab-label);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		text-decoration: none;
		cursor: pointer;
	}
	.item[aria-current] {
		color: var(--white);
		font-weight: var(--w-bold);
	}
	.item:focus-visible {
		outline: 3px solid var(--white);
		outline-offset: -3px;
	}
	/* The call to action: a white pill with navy text, at every width. It stands a little apart
	   from the other items so it reads as a button, not as the item you are on. */
	.item.fill,
	.item.fill[aria-current] {
		background: var(--white);
		color: var(--chrome);
		font-weight: var(--w-bold);
	}
	/* Not under 400px: there the gap would take the item under 44px. */
	@media (min-width: 480px) {
		.item.fill {
			margin-inline: var(--s-2);
		}
	}
	.item.fill:focus-visible {
		outline-offset: 2px;
	}
	.item.fill .sw {
		display: none !important;
	}
	@media (hover: hover) {
		.item.fill:hover {
			background: var(--skybg);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.item {
			transition: background-color var(--dur-1) var(--press);
		}
	}
	.lbl {
		position: relative;
		display: grid;
		max-width: 100%;
		overflow: hidden;
		white-space: nowrap;
	}
	.t,
	.t2 {
		grid-area: 1 / 1;
		text-overflow: ellipsis;
		overflow: hidden;
	}
	.t2,
	.sw {
		display: none;
	}
	/* The current place: one named element so it glides to the new link on a page change. */
	.pill {
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: color-mix(in srgb, var(--white) 18%, transparent);
		view-transition-name: dock-indicator;
	}

	/* Phones: one steady width, five equal places. */
	@media (max-width: 719.98px) {
		.dock {
			width: calc(100% - 16px);
			max-width: 26rem;
		}
		.item {
			min-width: 0;
			padding-inline: var(--s-h);
		}
	}

	@media (min-width: 720px) {
		li {
			flex: 0 0 auto;
		}
		.item {
			flex-direction: row;
			min-width: 0;
			min-height: 44px;
			padding: 0 var(--s-4);
			font-size: var(--t-sm);
		}
		.ic {
			display: none;
		}
	}

	/* A mouse (or keyboard focus) gets the swipe: sky then white rise behind the label and
	   the label rolls to a navy copy. About 450ms; nothing moves for reduced motion. */
	@media (min-width: 720px) and (hover: hover) and (pointer: fine) {
		.item {
			overflow: hidden;
		}
		.sw {
			display: block;
			position: absolute;
			inset: 0;
			z-index: -1;
			border-radius: inherit;
			pointer-events: none;
			transform: translateY(101%);
			transition: transform var(--dur-3) var(--ease-out);
		}
		.s1 {
			background: var(--sky);
		}
		.s2 {
			background: var(--white);
			transition-delay: 70ms;
		}
		.t2 {
			display: block;
			color: var(--chrome);
			transform: translateY(110%);
		}
		.t,
		.t2 {
			transition: transform var(--dur-3) var(--ease-out);
		}
		.item:hover .sw,
		.item:focus-visible .sw {
			transform: none;
		}
		.item:hover .t,
		.item:focus-visible .t {
			transform: translateY(-110%);
			transition-delay: 70ms;
		}
		.item:hover .t2,
		.item:focus-visible .t2 {
			transform: none;
			transition-delay: 70ms;
		}
		.item:focus-visible {
			outline-offset: -5px;
		}
	}
	/* ---- The Menu: the pill grown into a panel ---- */
	.dock.under {
		visibility: hidden;
	}
	.menu {
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--white);
		overflow: hidden;
	}
	/* The page behind dims and blurs a little; a click on it closes the menu. */
	.menu::backdrop {
		background: color-mix(in srgb, var(--chrome) 48%, transparent);
		-webkit-backdrop-filter: blur(6px);
		backdrop-filter: blur(6px);
	}
	.panel {
		position: fixed;
		left: 0;
		right: 0;
		bottom: max(var(--s-3), env(safe-area-inset-bottom));
		margin-inline: auto;
		/* Phones: the pill's own width, so the row sits exactly where the pill was. */
		width: calc(100% - 16px);
		max-width: 26rem;
		display: flex;
		flex-direction: column;
		max-height: calc(100dvh - var(--topline-h) - 24px);
		border-radius: var(--r-xl);
		-webkit-backdrop-filter: blur(16px) saturate(1.2);
		backdrop-filter: blur(16px) saturate(1.2);
		background: color-mix(in srgb, var(--chrome) 94%, transparent);
		box-shadow: 0 18px 44px -16px rgba(2, 16, 40, 0.6); /* raw-ok: one-off drop shadow tuned to this surface, no matching --elev step */
	}
	@media (min-width: 720px) {
		.panel {
			width: min(35rem, calc(100% - 24px));
			max-width: none;
		}
	}
	.row {
		flex: none;
		padding: var(--s-1);
	}
	.row ul {
		justify-content: center;
	}
	/* No Dock on this page: the panel drops from the corner, so its row is on top and Close is
	   where Menu was. */
	.panel.drop {
		flex-direction: column-reverse;
		top: max(var(--s-3), env(safe-area-inset-top));
		bottom: auto;
		/* It covers the corners, so it may use the whole height. */
		max-height: calc(100dvh - 24px);
	}
	.drop .row ul {
		justify-content: flex-end;
	}
	.drop .row li {
		flex: none;
	}
	.drop .closer {
		flex-direction: row;
		gap: var(--s-2);
		min-width: var(--tap);
		padding-inline: var(--s-4);
		font-size: var(--t-sm);
	}
	.drop .scroll {
		padding-top: 0;
		padding-bottom: var(--s-5);
	}
	@media (min-width: 720px) {
		.panel.drop {
			left: auto;
			right: var(--pub-gutter);
		}
	}
	.scroll {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--s-5) var(--s-5) var(--s-2);
	}
	.places {
		display: block;
	}
	.places li {
		display: block;
		flex: none;
	}
	.big {
		display: grid;
		grid-template-columns: 4.5rem minmax(0, 1fr);
		align-items: center;
		gap: var(--s-4);
		min-height: var(--tap);
		padding: var(--s-2) 0;
		color: var(--white);
		text-decoration: none;
	}
	@media (min-width: 720px) {
		.big {
			grid-template-columns: 6rem minmax(0, 1fr);
		}
	}
	/* The picture: a small rounded frame, the navy panel when there is no ready photo. */
	.thumb {
		display: block;
		aspect-ratio: 4 / 3;
		overflow: hidden;
		border-radius: var(--r-sm);
		background: color-mix(in srgb, var(--side-ink-strong) 10%, transparent);
	}
	.thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.words {
		min-width: 0;
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.thumb img {
			transition: transform var(--dur-3) var(--ease-out);
		}
		.big:is(:hover, :focus-visible) .thumb img {
			transform: scale(1.08);
		}
	}
	.bt {
		display: block;
		font-weight: var(--w-medium);
		font-size: var(--t-2xl);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
	}
	.bd {
		display: block;
		margin-top: var(--s-h);
		font-size: var(--t-sm);
		color: var(--side-ink);
	}
	.big[aria-current='page'] .bt {
		color: var(--side-mark);
	}
	.big:focus-visible,
	.signin:focus-visible,
	.try:focus-visible {
		outline: 3px solid var(--white);
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	.more {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		margin-top: var(--s-4);
		padding-top: var(--s-4);
		border-top: 1px solid var(--side-line);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.signin,
	.try {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-5);
		border-radius: var(--r-pill);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		text-decoration: none;
	}
	.signin {
		box-shadow: inset 0 0 0 var(--ring-w-1h)
			color-mix(in srgb, var(--side-ink-strong) 45%, transparent);
		color: var(--side-ink-strong);
	}
	.try {
		background: var(--white);
		color: var(--chrome);
	}
	/* One under the other on a phone, side by side from 720px, so the panel fits a small laptop. */
	.choices {
		display: grid;
		gap: var(--s-3) var(--s-6);
	}
	@media (min-width: 720px) {
		.choices {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	/* Close is a plain item, never the call to action: a small x before the word, a quiet hover. */
	@media (min-width: 720px) {
		.item.closer {
			gap: var(--s-2);
		}
		.item.closer .ic {
			display: inline-flex;
		}
	}
	.item.closer .sw,
	.item.closer .t2 {
		display: none !important;
	}
	.item.closer .t {
		transform: none !important;
	}
	@media (hover: hover) {
		.item.closer:hover {
			background: color-mix(in srgb, var(--white) 14%, transparent);
		}
	}
	.panel .pill {
		view-transition-name: none;
	}
	/* The links rise in 35ms apart, alongside the 320ms morph. */
	@media (prefers-reduced-motion: no-preference) {
		.menu[open] .rise {
			animation: rise var(--dur-2) var(--ease-out) backwards;
			animation-delay: calc(40ms + var(--i, 0) * 35ms);
		}
		.menu[open]::backdrop {
			animation: scrim var(--dur-2) var(--ease-out);
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(16px);
		}
	}
	@keyframes scrim {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sw,
		.t,
		.t2 {
			display: none !important;
		}
		.t {
			display: block !important;
		}
		.item:hover {
			background: color-mix(in srgb, var(--white) 14%, transparent);
		}
	}
</style>
