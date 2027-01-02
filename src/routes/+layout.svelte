<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { afterNavigate, beforeNavigate, onNavigate, replaceState } from '$app/navigation';
	import { toast } from '#lib/toast.svelte.js';
	import { shutWords } from '#lib/shut.js';
	import { jobColourCss, setCatalog } from '#lib/catalog.js';
	import { setTeamNames } from '#lib/team-names.js';
	import { setTeamFeatures } from '#lib/team-features.js';
	import NavProgress from '#lib/components/NavProgress.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import UpdateNotice from '#lib/components/pwa/UpdateNotice.svelte';
	import KeepNextSunday from '#lib/components/pwa/KeepNextSunday.svelte';
	import AppBadge from '#lib/components/pwa/AppBadge.svelte';
	import {
		CARD_VT,
		cardOf,
		cardOpens,
		morphsTo,
		navKind,
		prefersReducedMotion,
		publicVt
	} from '#lib/motion.js';
	import { startImageFade } from '#lib/image-fade.js';
	import { startPressThrough, watchChange } from '#lib/press-through.js';
	import { syncTextSizeFromCookie } from '#lib/text-size.js';
	import { syncThemeFromCookie } from '#lib/theme.js';
	import { startVitals } from '#lib/vitals.js';
	import { lookFor, setLook } from '#lib/look.js';
	import { navigating, page } from '$app/state';
	import { setQuietBusy } from '#lib/quiet.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	// The places and services' own words, set before anything below draws them (catalog.ts).
	// svelte-ignore state_referenced_locally
	setCatalog(data.catalog);
	$effect.pre(() => setCatalog(data.catalog));
	// The teams' own words (team-names.ts), set before anything below draws a team's name.
	// svelte-ignore state_referenced_locally
	setTeamNames(data.teamNames);
	$effect.pre(() => setTeamNames(data.teamNames));
	// The same features as the server, so the menus the browser draws agree with its `can()`.
	// svelte-ignore state_referenced_locally
	setTeamFeatures(data.teamFeatures);
	$effect.pre(() => setTeamFeatures(data.teamFeatures));
	// A first job a leader gave another colour wears it everywhere (catalog.ts `jobColourCss`).
	const jobColours = $derived(jobColourCss(data.catalog?.jobs));

	// Background refreshes of the frame hold off while a page is on its way (#lib/quiet.ts).
	setQuietBusy(() => !!navigating.to);

	// Launch screen (app.html, DESIGN.md "Launch screen"): the app's code is running, so the meter
	// moves on; once the page is hydrated and drawn the mark is handed to the header logo.
	if (typeof window !== 'undefined') window.cvLaunch?.step(0.85);
	onMount(() => {
		// A frame first, so the page is drawn under the field; the timer covers a tab with no frames.
		const go = () => window.cvLaunch?.done();
		requestAnimationFrame(go);
		setTimeout(go, 300);
	});

	// The app has started (its first navigation is done): hooks.client.ts waits for this before
	// it reloads the data of a saved screen it opened on (`cv:started`).
	afterNavigate((nav) => {
		if (nav.type === 'enter') window.dispatchEvent(new Event('cv:started'));
		// Sent home from a page that is not open to them (`?shut=`, src/lib/shut.ts): say why once,
		// then take the reason off the address so a reload or a share does not say it again.
		const why = shutWords(page.url.searchParams.get('shut'));
		if (why) {
			toast.show({ message: why, tone: 'info' });
			const clean = new URL(page.url.href);
			clean.searchParams.delete('shut');
			replaceState(clean, page.state);
		}
	});

	// Speed on real devices, one session in four, signed-in pages only (#lib/vitals.ts; the leaders'
	// Speed part of Hub upkeep). Counts by page pattern; nobody is named.
	startVitals({ beforeNavigate, afterNavigate, signedIn: () => !!page.data.hubHome });

	// A page served from the offline cache may carry an old data-theme; the cookie is the truth.
	$effect(() => {
		syncThemeFromCookie();
		syncTextSizeFromCookie();
	});

	// The hub look on the signed-in app, the public look elsewhere (src/lib/look.ts).
	$effect(() => setLook(lookFor(page.route.id, !!page.error)));

	// Pictures fade in as they finish loading (#lib/image-fade.ts, app.css).
	$effect(() => startImageFade());

	// A press while a page is changing ends the change and counts (#lib/press-through.ts).
	$effect(() => startPressThrough());

	// Page changes: a View Transition (DESIGN.md "Motion"). The sidebar, phone header and tab
	// bar are named in their components so they hold still while the page slides and fades.
	// A view tab on the same page cross-fades; other same-page changes (filters, form
	// re-renders) and reduced motion get no transition.
	//
	// Between public pages (DESIGN.md "Public page transitions"): the framed open, plus a carry-over.
	// The link you tapped becomes the next page's title, and the picture on its card grows into the
	// next page's hero. The two names (`pub-title`, `pub-photo`) are set only for the length of
	// one transition, on the tapped link and on the arriving page's h1 and `[data-vt-hero]`, so
	// never twice on a page. Back reverses it onto the same link. Sign in gets its own sheet.
	const TITLE = 'pub-title';
	const PHOTO = 'pub-photo';
	/** The signed-in panel, named for one page change only (see `namePanel` below). */
	const PAGE_VT = 'page';
	/** Where the last carry-over started, so Back can land on the same link. */
	let lastMorph: { from: string; to: string; href: string; index: number } | null = null;

	const pathOf = (p: string | undefined) => (p ? p.replace(/\/+$/, '') || '/' : '');
	function onScreen(el: Element | null | undefined): el is HTMLElement {
		if (!(el instanceof HTMLElement)) return false;
		const r = el.getBoundingClientRect();
		return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
	}
	/** Inside named chrome (the Dock, the corners): leave it there, it holds still. */
	function inChrome(el: Element): boolean {
		for (let n: Element | null = el.parentElement; n && n !== document.body; n = n.parentElement) {
			if (getComputedStyle(n).viewTransitionName !== 'none') return true;
		}
		return false;
	}
	/** The picture on the tapped link's card, if the card is on screen. */
	function cardPhoto(link: Element): HTMLElement | null {
		const card = link.closest('li, article');
		const pic = card?.querySelector('img, video, [data-vt-photo]');
		return card && onScreen(pic) ? pic : null;
	}
	function linksTo(href: string): HTMLAnchorElement[] {
		return [...document.querySelectorAll<HTMLAnchorElement>('main a[href]')].filter(
			(a) => a.href === href
		);
	}
	function arrivingTitle(): HTMLElement | null {
		const h = document.querySelector('main h1');
		return onScreen(h) ? h : null;
	}
	function arrivingHero(): HTMLElement | null {
		const h = document.querySelector('main [data-vt-hero]');
		return onScreen(h) ? h : null;
	}

	// Signed-in areas (DESIGN.md "Card opens into its page"): a tapped card in a `[data-vt-cards]`
	// list grows into the next page's header (`[data-vt-detail]`, else its h1), and going back
	// (Back, or the page's back link) shrinks the header into the same card. One name,
	// `hub-card`, on one element at a time, for that one transition only.
	let lastCard: { from: string; to: string; href: string; index: number } | null = null;
	function cardLinks(href: string): HTMLAnchorElement[] {
		return [...document.querySelectorAll<HTMLAnchorElement>('main a[href]')].filter(
			(a) => a.href === href && !!cardOf(a)
		);
	}
	function detailHead(): HTMLElement | null {
		const h = document.querySelector('main [data-vt-detail]') ?? document.querySelector('main h1');
		return onScreen(h) ? h : null;
	}

	onNavigate((navigation) => {
		if (!document.startViewTransition || prefersReducedMotion()) return;
		const target = 'event' in navigation ? (navigation.event?.target as Element | null) : null;
		const from = pathOf(navigation.from?.url.pathname);
		const to = pathOf(navigation.to?.url.pathname);
		const kind = navKind(
			navigation.from?.url.pathname,
			navigation.to?.url.pathname,
			navigation.type,
			'delta' in navigation ? (navigation.delta as number) : undefined,
			!!target?.closest?.('[data-vt-tab]')
		);
		if (!kind) return;
		const root = document.documentElement;
		root.dataset.nav = kind;
		// The person has already watched the loading bar (NavProgress sets data-wait after 150ms):
		// the old page leaves faster, so the wait is not made longer by the exit (app.css).
		if (root.dataset.wait !== undefined) root.dataset.waited = '';
		else delete root.dataset.waited;
		// Both ends public: the framed page transition, or the sign-in sheet (app.css). Signed-in
		// changes keep theirs.
		const pub = kind === 'tab' ? null : publicVt(from, to);
		if (pub) root.dataset.vt = pub;
		else delete root.dataset.vt;

		// The carry-over: name the leaving side now (the old snapshot is taken from these).
		const named: HTMLElement[] = [];
		const nameIt = (el: HTMLElement | null, n: string) => {
			if (!el) return false;
			el.style.viewTransitionName = n;
			named.push(el);
			return true;
		};
		let landOn: { href: string; index: number } | null = null;
		let wantPhoto = false;
		const link = target?.closest?.('a[href]') as HTMLAnchorElement | null;
		if (pub === 'frame' && kind === 'forward' && link && !inChrome(link)) {
			if (morphsTo(from, navigation.to?.url ?? null, location.origin) && onScreen(link)) {
				wantPhoto = nameIt(cardPhoto(link), PHOTO);
				nameIt(link, TITLE);
				const inMain = linksTo(link.href);
				lastMorph = { from, to, href: link.href, index: Math.max(0, inMain.indexOf(link)) };
			} else lastMorph = null;
		} else if (
			pub === 'frame' &&
			kind === 'back' &&
			lastMorph?.to === from &&
			lastMorph.from === to
		) {
			// Back to where the last carry-over started: the title and hero go home to the link.
			nameIt(arrivingTitle(), TITLE);
			wantPhoto = nameIt(arrivingHero(), PHOTO);
			landOn = lastMorph;
			lastMorph = null;
		} else if (pub !== 'frame' || kind !== 'back') lastMorph = null;

		// Signed-in: the card grows into the next page's header, or shrinks back into it.
		let cardArrive: (() => void) | null = null;
		if (!pub && kind !== 'tab') {
			const card = link ? cardOf(link) : null;
			if (
				link &&
				card &&
				kind === 'forward' &&
				cardOpens(from, navigation.to?.url ?? null, location.origin) &&
				onScreen(card)
			) {
				nameIt(card, CARD_VT);
				const inMain = cardLinks(link.href);
				lastCard = { from, to, href: link.href, index: Math.max(0, inMain.indexOf(link)) };
				cardArrive = () => nameIt(detailHead(), CARD_VT);
			} else if (lastCard && lastCard.to === from && lastCard.from === to) {
				const back = lastCard;
				if (nameIt(detailHead(), CARD_VT)) {
					cardArrive = () => {
						const l = cardLinks(back.href)[back.index];
						const c = l ? cardOf(l) : null;
						if (onScreen(c)) nameIt(c, CARD_VT);
					};
				}
				lastCard = null;
			} else lastCard = null;
		}

		// Signed-in: the frame (sidebar, rail, the panel's edges and corners) holds exactly still and
		// only the page inside the panel fades in (DESIGN.md "Page transitions"). The panel is named
		// `page` for this one transition only: a lasting name on <main> would cap its fixed children
		// and stop any blur inside it (vault gotchas). The same <main> usually stays across the
		// change; a change of shell gets the name on the new one once it is drawn.
		const panels: HTMLElement[] = [];
		const namePanel = () => {
			if (pub) return;
			const p = document.querySelector<HTMLElement>('main.panel');
			if (!p || panels.includes(p)) return;
			p.style.viewTransitionName = PAGE_VT;
			panels.push(p);
			root.dataset.navPage = '';
		};
		delete root.dataset.navPage;
		namePanel();

		const clear = () => {
			for (const el of named) el.style.viewTransitionName = '';
		};
		return new Promise((resolve) => {
			const vt = document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
				namePanel();
				// The arriving side, once the new page is drawn (and Back has restored the scroll).
				if (!named.length) return;
				// The old snapshot is taken: drop the leaving names first. A link that outlives the
				// page (the Menu panel's, in the Dock) would otherwise share its name with the new
				// h1, and the browser aborts a transition with a name used twice.
				clear();
				named.length = 0;
				if (cardArrive) cardArrive();
				else if (landOn) {
					const back = linksTo(landOn.href)[landOn.index];
					if (back && onScreen(back)) {
						nameIt(back, TITLE);
						if (wantPhoto) nameIt(cardPhoto(back), PHOTO);
					}
				} else {
					nameIt(arrivingTitle(), TITLE);
					if (wantPhoto) nameIt(arrivingHero(), PHOTO);
				}
			});
			watchChange(vt);
			void vt.finished.finally(() => {
				clear();
				for (const p of panels) p.style.viewTransitionName = '';
				delete root.dataset.vt;
				delete root.dataset.navPage;
			});
		});
	});

	// Smooth scrolling is for jumps inside a page (app.css). A change of page, or of its query,
	// resets the scroll at once: hold smooth scrolling off until that has happened.
	beforeNavigate((navigation) => {
		const from = navigation.from?.url;
		const to = navigation.to?.url;
		if (from && to && from.pathname === to.pathname && from.search === to.search) return;
		const root = document.documentElement;
		root.dataset.navigating = '';
		void navigation.complete
			.catch(() => {})
			.finally(() => requestAnimationFrame(() => delete root.dataset.navigating));
	});
</script>

<!-- favicon.png is the icon from crestviewchurch.com (50x50); the home-screen icons and the
     manifest are in static/ (rendered by scripts/render-brand-assets.mjs). -->
<svelte:head>
	<link rel="icon" type="image/png" href="/favicon.png" />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	{#if jobColours}{@html `<style>${jobColours}</style>`}{/if}
</svelte:head>

{@render children()}
<KeepNextSunday />

<!-- Feedback for every area (DESIGN.md "Feedback"): the loading bar and the toast stack. -->
<NavProgress />
<Toast />
<UpdateNotice />
<AppBadge />
