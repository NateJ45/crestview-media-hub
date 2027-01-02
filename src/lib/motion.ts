// The motion system (docs/DESIGN.md "Motion"). Page changes use the View Transitions API
// from the root layout; this module holds the pieces pages use: reduced-motion checks,
// shared-element names, the scroll reveal action and Svelte transition presets.
import { cubicOut } from 'svelte/easing';
import { crossfade, fade, type TransitionConfig } from 'svelte/transition';
import { flip, type AnimationConfig } from 'svelte/animate';
import { tick } from 'svelte';
import { watchChange } from './press-through.js';

/** The CSS duration tokens, for the helpers that animate from script (motion.spec.ts keeps
 *  them equal to app.css). `press`: --dur-1, `swap`: --dur-swap, `move`: --dur-move. */
export const DUR = { press: 120, swap: 160, move: 220, sheet: 280, count: 520 } as const;
/** --ease-out, as a string for the Web Animations API. */
export const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

/** True when the reader asked for reduced motion (always false on the server). */
export function prefersReducedMotion(): boolean {
	return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * A view-transition-name for a shared element, safe to put in a style attribute:
 * `style:view-transition-name={vtName('sunday', card.id)}` on the card and the same on the
 * detail page's header. Names must be unique on a page, so key them by id.
 */
export function vtName(...parts: (string | number)[]): string {
	return parts
		.join('-')
		.toLowerCase()
		.replace(/[^a-z0-9-]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.replace(/^(\d)/, 'n$1');
}

/** Which way a page change goes, for the slide direction. */
export function navDirection(type: string, delta: number | undefined): 'back' | 'forward' {
	return type === 'popstate' && (delta ?? 0) < 0 ? 'back' : 'forward';
}

/**
 * Reveal on scroll: `use:reveal` or `use:reveal={{ index: i }}` for a short stagger.
 * Only elements that start below the fold are hidden first, so nothing on the first screen
 * flashes, and the hidden state is a transform plus opacity (no layout shift). Reduced
 * motion: does nothing.
 */
export function reveal(node: HTMLElement, opts: { index?: number } = {}) {
	if (prefersReducedMotion() || typeof IntersectionObserver !== 'function') return {};
	if (node.getBoundingClientRect().top < innerHeight * 0.92) return {};
	node.style.setProperty('--reveal-delay', `${Math.min(opts.index ?? 0, 6) * 50}ms`);
	node.dataset.reveal = 'pending';
	const io = new IntersectionObserver(
		(entries) => {
			for (const e of entries) {
				if (!e.isIntersecting) continue;
				node.dataset.reveal = 'in';
				io.disconnect();
			}
		},
		{ rootMargin: '0px 0px -8% 0px' }
	);
	io.observe(node);
	return { destroy: () => io.disconnect() };
}

/**
 * `animate:listFlip` on the direct child of a keyed `{#each}`: rows glide to their new place
 * when the list changes (200ms). Reduced motion: they jump, no movement.
 */
export function listFlip(
	node: Element,
	fromTo: { from: DOMRect; to: DOMRect },
	params: { duration?: number } = {}
): AnimationConfig {
	if (prefersReducedMotion()) return { duration: 0 };
	return flip(node, fromTo, { duration: 200, easing: cubicOut, ...params });
}

/**
 * A pair of transitions for a card that leaves one keyed list and lands in another (a board
 * card changing column): `out:send={{ key }}` and `in:receive={{ key }}` with the same key, plus
 * `animate:listFlip` for its neighbours. Make one pair per board. Reduced motion: no movement.
 */
export function cardCrossfade() {
	return crossfade({
		duration: (d) => (prefersReducedMotion() ? 0 : Math.min(320, 160 + Math.sqrt(d) * 6)),
		easing: cubicOut,
		fallback: (node) => (prefersReducedMotion() ? { duration: 0 } : fade(node, { duration: 120 }))
	});
}

/** Svelte transition: a short rise and fade, for things that appear in place ({#if}). */
export function rise(
	_node: Element,
	{ delay = 0, duration = 220, y = 8 }: { delay?: number; duration?: number; y?: number } = {}
): TransitionConfig {
	if (prefersReducedMotion()) return { duration: 0 };
	return {
		delay,
		duration,
		easing: cubicOut,
		css: (t) => `opacity: ${t}; transform: translateY(${(1 - t) * y}px)`
	};
}

/**
 * Svelte transition for something that opens and closes in place (`transition:expand` on a
 * block inside a plain `{#if}`, never one with an `{:else}`, which would draw both at once):
 * the height eases open while it fades in, and closes the same way, so the content below
 * glides instead of jumping. Reduced motion: a short fade, nothing travels.
 */
export function expand(
	node: Element,
	{ duration = DUR.move }: { duration?: number } = {}
): TransitionConfig {
	if (prefersReducedMotion()) return fade(node, { duration: DUR.press });
	const cs = getComputedStyle(node);
	const h = parseFloat(cs.height) || 0;
	const pt = parseFloat(cs.paddingTop) || 0;
	const pb = parseFloat(cs.paddingBottom) || 0;
	const mt = parseFloat(cs.marginTop) || 0;
	const mb = parseFloat(cs.marginBottom) || 0;
	const bt = parseFloat(cs.borderTopWidth) || 0;
	const bb = parseFloat(cs.borderBottomWidth) || 0;
	return {
		duration,
		easing: cubicOut,
		css: (t) =>
			`overflow: hidden; opacity: ${Math.min(1, t * 1.6)}; height: ${t * h}px;` +
			` padding-top: ${t * pt}px; padding-bottom: ${t * pb}px;` +
			` margin-top: ${t * mt}px; margin-bottom: ${t * mb}px;` +
			` border-top-width: ${t * bt}px; border-bottom-width: ${t * bb}px;`
	};
}

/**
 * Run a change that repaints the whole page at once (theme, text size) as a short cross-fade
 * instead of a snap: a View Transition with `data-nav="swap"` (app.css). Where View
 * Transitions are missing or motion is reduced, it just runs the change.
 */
export function softSwap(change: () => void): void {
	const doc = typeof document === 'undefined' ? null : document;
	if (!doc?.startViewTransition || prefersReducedMotion()) {
		change();
		return;
	}
	const root = doc.documentElement;
	root.dataset.nav = 'swap';
	const vt = doc.startViewTransition(change);
	watchChange(vt, { samePage: true });
	void vt.finished.finally(() => {
		if (root.dataset.nav === 'swap') delete root.dataset.nav;
	});
}

/** A place inside Chat: the home, a room, a direct message, its settings. */
const inChat = (path: string | undefined): boolean =>
	!!path && (path === '/my/chat' || path.startsWith('/my/chat/'));

/** Which transition a navigation gets: a slide for a new page, a cross-fade for a view tab
 *  on the same page (a tap on a `[data-vt-tab]` link), nothing for other same-page changes. */
export function navKind(
	from: string | undefined,
	to: string | undefined,
	type: string,
	delta: number | undefined,
	onTab: boolean
): 'forward' | 'back' | 'tab' | null {
	if (from === to) return onTab ? 'tab' : null;
	// Inside Chat the frame stays and only the conversation changes: it swaps in place, with no
	// page transition over it (a cross-fade there reads as a flash; DESIGN.md "Chat").
	if (inChat(from) && inChat(to)) return null;
	return navDirection(type, delta);
}

/** Two boxes in the same place at the same size (within half a pixel). */
export function sameBox(a: Box, b: Box): boolean {
	return (
		Math.abs(a.left - b.left) < 0.5 &&
		Math.abs(a.top - b.top) < 0.5 &&
		Math.abs(a.width - b.width) < 0.5 &&
		Math.abs(a.height - b.height) < 0.5
	);
}

/**
 * `use:slideMark={{ key, mark, glide }}` on a navigation (top bar, phone bar, tab strip) whose
 * current item holds one marker element (`mark`, a selector). A page change moves the marker
 * inside the View Transition (it is a named element). But the frame marks the pressed item at
 * once, before the page's data is in (nav-pending.ts), and that happens outside any transition:
 * with `glide` true the marker slides from the old item to the new one instead of jumping
 * (transform only, `--dur-move`). Reduced motion: it moves at once.
 */
export function slideMark(node: HTMLElement, opts: { key: unknown; mark: string; glide: boolean }) {
	let { key, mark } = opts;
	let was: Box | null = null;
	const find = () => node.querySelector<HTMLElement>(mark);
	const measure = () => {
		const el = find();
		was = el && el.offsetWidth ? el.getBoundingClientRect() : null;
	};
	measure();
	// Where the marker is when the press starts (the list may have scrolled since the last move).
	document.addEventListener('pointerdown', measure, true);
	document.addEventListener('keydown', measure, true);
	return {
		update(o: { key: unknown; mark: string; glide: boolean }) {
			mark = o.mark;
			if (o.key === key) return;
			key = o.key;
			const from = was;
			const el = find();
			const to = el && el.offsetWidth ? el.getBoundingClientRect() : null;
			was = to;
			const start = o.glide && from && to && !sameBox(from, to) ? glideFrom(from, to) : null;
			if (!start || !el || prefersReducedMotion() || typeof el.animate !== 'function') return;
			el.animate(
				[
					{ transform: start, transformOrigin: '0 0' },
					{ transform: 'none', transformOrigin: '0 0' }
				],
				{ duration: DUR.move, easing: EASE_OUT }
			);
		},
		destroy() {
			document.removeEventListener('pointerdown', measure, true);
			document.removeEventListener('keydown', measure, true);
		}
	};
}

/** `use:changed`: when the words inside change (a chip, a lamp, a figure), the new ones fade
 *  in. Opacity only, so reduced motion keeps it. Not for text that ticks every second. */
export function changed(node: HTMLElement) {
	if (typeof MutationObserver !== 'function' || typeof node.animate !== 'function') return {};
	let last = node.textContent;
	const mo = new MutationObserver(() => {
		if (node.textContent === last) return;
		last = node.textContent;
		node.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: DUR.swap, easing: EASE_OUT });
	});
	mo.observe(node, { childList: true, characterData: true, subtree: true });
	return { destroy: () => mo.disconnect() };
}

/**
 * `use:slideThumb={{ value, selected }}` on a group with one `[data-thumb]` child (absolute,
 * top left): the thumb sits behind the selected item and glides to the next one when `value`
 * changes (transform only; a list of different heights, such as "On this page", also scales
 * from the old height, so give that thumb `transform-origin: 0 0`). The group gets
 * `data-thumbed` so CSS can drop the static fill that
 * a page without script keeps. Reduced motion: it moves at once.
 */
export function slideThumb(node: HTMLElement, opts: { value: unknown; selected: string }) {
	const thumb = node.querySelector<HTMLElement>(':scope > [data-thumb]');
	if (!thumb) return {};
	let selected = opts.selected;
	let value = opts.value;
	let at: { x: number; y: number; w: number; h: number } | null = null;
	function place(animate: boolean) {
		const el = node.querySelector<HTMLElement>(selected);
		if (!el || !el.offsetWidth) {
			thumb!.style.opacity = '0';
			delete node.dataset.thumbed;
			at = null;
			return;
		}
		// Layout offsets, not getBoundingClientRect: a parent mid-transform (a menu scaling in)
		// would bake its scale into the thumb, and no resize follows to correct it.
		let x = 0;
		let y = 0;
		for (
			let p: HTMLElement | null = el;
			p && p !== node;
			p = p.offsetParent as HTMLElement | null
		) {
			x += p.offsetLeft;
			y += p.offsetTop;
		}
		const next = { x, y, w: el.offsetWidth, h: el.offsetHeight };
		const was = at;
		at = next;
		node.dataset.thumbed = '';
		Object.assign(thumb!.style, {
			opacity: '1',
			width: `${next.w}px`,
			height: `${next.h}px`,
			transform: `translate(${next.x}px, ${next.y}px)`
		});
		if (!animate || !was || prefersReducedMotion() || typeof thumb!.animate !== 'function') return;
		thumb!.animate(
			[
				{
					transform: `translate(${was.x}px, ${was.y}px) scale(${was.w / next.w}, ${was.h / next.h})`
				},
				{ transform: `translate(${next.x}px, ${next.y}px) scale(1)` }
			],
			{ duration: DUR.move, easing: EASE_OUT }
		);
	}
	place(false);
	const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => place(false)) : null;
	ro?.observe(node);
	return {
		update(o: { value: unknown; selected: string }) {
			selected = o.selected;
			if (o.value === value) return;
			value = o.value;
			// After the DOM has the new checked state.
			queueMicrotask(() => place(true));
		},
		destroy: () => ro?.disconnect()
	};
}

/** `in:appear` for a row or card added to a list on screen: a short rise and fade. */
export function appear(node: Element, params: { delay?: number } = {}): TransitionConfig {
	return rise(node, { duration: DUR.move, y: 6, ...params });
}

/** `out:leave` for a row removed from a list: a quick fade (reduced motion keeps the fade). */
export function leave(node: Element): TransitionConfig {
	return fade(node, { duration: DUR.press });
}

/** A box on screen, for `glideFrom`. */
type Box = { left: number; top: number; width: number; height: number };

/**
 * The starting transform for a marker that sits on box `to` and should appear to come from box
 * `from` (both grown by `outset` on every side): a translate plus a scale from the top left
 * corner. Pure, so it is tested without a browser.
 */
export function glideFrom(from: Box, to: Box, outset = 0): string {
	const w = (b: Box) => b.width + outset * 2;
	const h = (b: Box) => b.height + outset * 2;
	const dx = Math.round(from.left - to.left);
	const dy = Math.round(from.top - to.top);
	const sx = +(w(from) / w(to)).toFixed(4);
	const sy = +(h(from) / h(to)).toFixed(4);
	return `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
}

/**
 * `use:glideMark={{ key, selector }}` on the box that holds a list or grid with one marked item
 * (the live run's "Now"): when `key` changes, ONE ring glides from the item that had the mark to
 * the one that has it now (`--dur-move`, eased out), then fades as the item's own mark takes
 * over, so the marker travels instead of blinking off in one place and on in another. While the
 * ring moves the new item carries `data-gliding`: its component hides its own outline or fill for
 * that moment. The ring is drawn inside this box (made `position: relative` if it was static),
 * so it scrolls with the items. `outset` grows the ring past the item (a tile's outline sits
 * outside it); `ring` is its box-shadow. Transform and opacity only. Reduced motion, no Web
 * Animations, or no item before: nothing moves, the mark just changes.
 */
export function glideMark(
	node: HTMLElement,
	opts: { key: unknown; selector: string; outset?: number; ring?: string }
) {
	let o = opts;
	let prev: Element | null = node.querySelector(o.selector);
	let ghost: HTMLElement | null = null;
	let held: HTMLElement | null = null;
	let gen = 0;

	const clear = () => {
		ghost?.remove();
		ghost = null;
		if (held) delete held.dataset.gliding;
		held = null;
	};

	function run() {
		const next = node.querySelector<HTMLElement>(o.selector);
		const from = prev;
		prev = next;
		if (!from || !next || from === next || !from.isConnected) return;
		if (prefersReducedMotion() || typeof next.animate !== 'function') return;
		const a = from.getBoundingClientRect();
		const b = next.getBoundingClientRect();
		if (!a.width || !b.width) return;
		clear();
		if (getComputedStyle(node).position === 'static') node.style.position = 'relative';
		const base = node.getBoundingClientRect();
		const out = o.outset ?? 0;
		const g = document.createElement('span');
		g.setAttribute('aria-hidden', 'true');
		g.dataset.glideMark = '';
		Object.assign(g.style, {
			position: 'absolute',
			left: `${b.left - base.left - node.clientLeft + node.scrollLeft - out}px`,
			top: `${b.top - base.top - node.clientTop + node.scrollTop - out}px`,
			width: `${b.width + out * 2}px`,
			height: `${b.height + out * 2}px`,
			borderRadius: getComputedStyle(next).borderRadius,
			boxShadow: o.ring ?? 'inset 0 0 0 3px var(--acc)',
			pointerEvents: 'none',
			zIndex: '2',
			transformOrigin: '0 0'
		});
		node.appendChild(g);
		ghost = g;
		held = next;
		next.dataset.gliding = '';
		const mine = ++gen;
		const move = g.animate([{ transform: glideFrom(a, b, out) }, { transform: 'none' }], {
			duration: DUR.move,
			easing: EASE_OUT
		});
		// A newer glide or destroy (gen moved on) has already cleared this one; a cancelled
		// animation rejects `finished`, which is fine to ignore.
		const done = () => {
			g.remove();
			if (ghost === g) ghost = null;
		};
		move.finished.then(
			() => {
				if (mine !== gen) return;
				if (held) delete held.dataset.gliding;
				held = null;
				g.animate([{ opacity: 1 }, { opacity: 0 }], {
					duration: DUR.swap,
					easing: 'ease-out',
					fill: 'forwards'
				}).finished.then(done, done);
			},
			() => {
				// Cancelled: never leave the item without its own mark.
				if (mine === gen) clear();
				done();
			}
		);
	}

	return {
		update(next: typeof opts) {
			const changed = next.key !== o.key;
			o = next;
			// After the items have their new classes (the same microtask, before the next paint).
			if (changed) void tick().then(run);
		},
		destroy() {
			gen++;
			clear();
		}
	};
}

/**
 * The finish of a checklist: each ticked box in `boxes` swells once and settles, top to bottom
 * (a 35ms stagger, capped so a long list still ends within half a second). Scale only, from
 * script with the Web Animations API, so it never re-runs on a re-render. Reduced motion or no
 * Web Animations: nothing.
 */
export function ripple(boxes: Iterable<Element>): void {
	if (prefersReducedMotion()) return;
	let i = 0;
	for (const el of boxes) {
		if (typeof el.animate !== 'function') return;
		el.animate(
			[
				{ transform: 'scale(1)' },
				{ transform: 'scale(1.16)', offset: 0.4 },
				{ transform: 'scale(1)' }
			],
			{ duration: DUR.move + 60, delay: Math.min(i, 8) * 35, easing: EASE_OUT }
		);
		i++;
	}
}

/** The app is running (`cv:started`, from the root layout). Until then the page on screen is the one
 *  the server sent. */
let appStarted = false;
if (typeof window !== 'undefined')
	window.addEventListener('cv:started', () => (appStarted = true), { once: true });

/**
 * A number that counts up once, the first time it scrolls into view: `<span use:countUp>{n}</span>`
 * (one text child, a whole number, optionally with a trailing "%"). It runs over `--dur-count`
 * (about half a second, the one motion allowed to outlast the 250ms rule, because it is data, not
 * chrome), eased out, then leaves the real text in place. The width is held with `ch` so nothing
 * shifts while the digits change. When the value later changes it counts from the old number to
 * the new one. Reduced motion, no IntersectionObserver or a value that is not a whole number:
 * does nothing, the number just is.
 *
 * A number that came with the page and is on screen before the app starts has been read already:
 * it stays as it is. Counted, a page opened by its address showed 84%, fell to 3% and climbed back.
 */
export function countUp(node: HTMLElement) {
	const text = node.firstChild;
	if (prefersReducedMotion() || typeof IntersectionObserver !== 'function') return {};
	if (!text || text.nodeType !== Node.TEXT_NODE) return {};
	const parse = (v: string) => /^(\d{1,6})(%?)$/.exec(v.trim());
	let shown = (text.nodeValue ?? '').trim();
	if (!parse(shown)) return {};
	const display = getComputedStyle(node).display;
	if (display === 'inline') node.style.display = 'inline-block';
	const hold = (v: string) => {
		if (display === 'inline' || display === 'inline-block') node.style.minWidth = `${v.length}ch`;
	};
	hold(shown);
	let raf = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let started = false;
	// The first thing the observer says is whether the number is on screen right now.
	let read = !appStarted;
	let target = shown;
	const mo = new MutationObserver(() => {
		const next = (text.nodeValue ?? '').trim();
		if (next === target) return;
		const from = parse(shown);
		target = next;
		cancelAnimationFrame(raf);
		clearTimeout(timer);
		const to = parse(next);
		if (!from || !to) return void (shown = next);
		hold(next);
		run(Number(from[1]), next);
	});
	const write = (v: string) => {
		shown = v;
		text.nodeValue = v;
		mo.takeRecords();
	};
	function run(from: number, final: string) {
		const m = parse(final)!;
		const to = Number(m[1]);
		const t0 = performance.now();
		write(`${from}${m[2]}`);
		const step = (now: number) => {
			const k = Math.min(1, (now - t0) / DUR.count);
			if (k < 1) {
				write(`${Math.round(from + (to - from) * (1 - (1 - k) ** 3))}${m[2]}`);
				raf = requestAnimationFrame(step);
			} else write(final);
		};
		raf = requestAnimationFrame(step);
	}
	const io = new IntersectionObserver((entries) => {
		if (started) return;
		if (!entries.some((e) => e.isIntersecting)) return void (read = false);
		started = true;
		io.disconnect();
		mo.observe(text, { characterData: true });
		// On a dashboard: count with the build (once its card has started to rise), and not at
		// all once the page has been seen this session.
		const b = buildState();
		if (b === 'still' || Number(parse(target)![1]) < 3) return;
		if (b !== 'in') return read ? undefined : run(0, target);
		// Script that arrives after the card has already shown its number (a slow full load)
		// leaves the number alone: a count from 0 then would be a flicker, not a build.
		const at = buildDelay(node) + BUILD_DATA_AT;
		const since = Date.now() - Number(document.documentElement.dataset.buildAt ?? Date.now());
		if (since > at + BUILD_LATE) return;
		write(`0${parse(target)![2]}`);
		timer = setTimeout(() => run(0, target), Math.max(0, at - since));
	});
	io.observe(node);
	return {
		destroy() {
			io.disconnect();
			mo.disconnect();
			cancelAnimationFrame(raf);
			clearTimeout(timer);
			if (text.nodeValue !== target) text.nodeValue = target;
		}
	};
}

/**
 * A short tap on phones that support it, for confirm-type actions (an "I'll be there", a ticked
 * step, a finished station). Silent where `navigator.vibrate` is missing, and under reduced
 * motion, which people also use to ask for less feedback.
 */
export function haptic(kind: 'tap' | 'done' = 'tap'): void {
	if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
	if (prefersReducedMotion()) return;
	try {
		navigator.vibrate(kind === 'done' ? [12, 40, 18] : 10);
	} catch {
		/* some browsers refuse without a recent tap: nothing to do */
	}
}

/** The public pages: a navigation between two of them gets the framed page transition (`data-vt`,
 *  app.css "Public page transitions"). A new public page goes in this list (motion.spec.ts asks). */
export function isPublicPath(path: string | undefined): boolean {
	if (!path) return false;
	return (
		path === '/' || /^\/(av|creative|worship|watch|learn|try|sign-in|privacy)(\/|$)/.test(path)
	);
}

const isSignIn = (path: string) => /^\/sign-in(\/|$)/.test(path);

/** Which public page transition a navigation gets (app.css "Public page transitions"):
 *  `frame` between two public pages, `sheet-in` from a public page into sign in, `sheet-out`
 *  from sign in back to a public page, `null` for anything else (the signed-in slide, or the
 *  steps inside sign in, which keep the short slide). */
export function publicVt(
	from: string | undefined,
	to: string | undefined
): 'frame' | 'sheet-in' | 'sheet-out' | null {
	if (!isPublicPath(from) || !isPublicPath(to)) return null;
	const a = isSignIn(from!);
	const b = isSignIn(to!);
	if (a && b) return null;
	if (b) return 'sheet-in';
	if (a) return 'sheet-out';
	return 'frame';
}

/** A link worth carrying its words (and its card's picture) into the next page: a plain link to
 *  another public page, not sign in (that has its own sheet), not a same-page anchor. */
export function morphsTo(fromPath: string, href: URL | null, origin: string): boolean {
	if (!href || href.origin !== origin) return false;
	const to = href.pathname.replace(/\/+$/, '') || '/';
	return to !== fromPath && publicVt(fromPath, to) === 'frame';
}

/* ---------------------------------------------------------------------------------------------
 * Card opens into its page (DESIGN.md "Card opens into its page"). In the signed-in areas a
 * tapped card in a `[data-vt-cards]` list (or a `[data-vt-card]`) grows into the next page's
 * header (`[data-vt-detail]`), and going back shrinks the header into the same card. One name,
 * `hub-card`, set only for one transition (the root layout), so it is never on a page twice.
 * ------------------------------------------------------------------------------------------- */

/** The one shared-element name a card and the header it opens into carry for one transition. */
export const CARD_VT = 'hub-card';

/** A tap worth growing into the next page: a link to another signed-in page on this site (the
 *  public pages have their own carry-over, and a same-page change keeps its own transition). */
export function cardOpens(fromPath: string, href: URL | null, origin: string): boolean {
	if (!href || href.origin !== origin) return false;
	const to = href.pathname.replace(/\/+$/, '') || '/';
	if (to === fromPath) return false;
	return !isPublicPath(fromPath) && !isPublicPath(to);
}

/** The card a tapped link belongs to: a `[data-vt-card]`, else its row or card inside a
 *  `[data-vt-cards]` list. Null for any other link. */
export function cardOf(link: Element): HTMLElement | null {
	const own = link.closest<HTMLElement>('[data-vt-card]');
	if (own) return own;
	const list = link.closest('[data-vt-cards]');
	if (!list) return null;
	const card = link.closest<HTMLElement>('li, tr, article');
	return card && list.contains(card) ? card : null;
}

/**
 * Open (or close) something on the same page out of the element that asked for it, as one View
 * Transition: `from` and the opened thing (`to()`, read after the change) share `hub-card`
 * for that transition only, and the page under it stays put (`data-nav="morph"`, app.css).
 * Used by `Sheet` (`from`). Without the API, or under reduced motion, it just runs the change.
 */
export function morphOpen(
	from: HTMLElement | null | undefined,
	change: () => void | Promise<void>,
	to: () => HTMLElement | null | undefined,
	closing = false
): Promise<void> {
	const doc = typeof document === 'undefined' ? null : document;
	const startEl = closing ? to() : from;
	if (!doc?.startViewTransition || prefersReducedMotion() || !startEl?.isConnected) {
		return Promise.resolve(change()).then(() => {});
	}
	const root = doc.documentElement;
	root.dataset.nav = 'morph';
	const named: HTMLElement[] = [];
	const name = (el: HTMLElement | null | undefined) => {
		if (!el) return;
		el.style.viewTransitionName = CARD_VT;
		named.push(el);
	};
	const clear = () => {
		for (const el of named) el.style.viewTransitionName = '';
		named.length = 0;
	};
	name(startEl);
	const vt = doc.startViewTransition(async () => {
		clear();
		await change();
		const end = closing ? from : to();
		if (end?.isConnected) name(end);
	});
	watchChange(vt, { samePage: true });
	return vt.finished
		.catch(() => {})
		.finally(() => {
			clear();
			if (root.dataset.nav === 'morph') delete root.dataset.nav;
		});
}

/**
 * Dashboards that build in on the first visit of a session (DESIGN.md "Dashboards build in"):
 * the headed cards rise in turn, lines draw, bars grow, rings fill and numbers count. app.html
 * holds the same list for a full page load (motion.spec.ts keeps them equal).
 */
export const BUILD_PAGES = ['/my', '/admin/report'] as const;
/** How long the build may run before the page settles to `still` (app.html uses the same). */
export const BUILD_MS = 1800;
/** When the data inside a card starts moving, after the card begins to rise (app.css
 *  `--build-data`, kept equal by motion.spec.ts). */
export const BUILD_DATA_AT = 160;
/** How late `countUp` may still start counting on a build (ms past its own start, measured
 *  from `data-build-at`); later than this the number has been on screen and stays put. */
export const BUILD_LATE = 250;
/** The sessionStorage key prefix that marks a dashboard as built this session. */
export const BUILD_SEEN = 'hub-built:';

/** `in`: first visit, build in. `still`: seen before (or a tab change, or reduced motion): draw
 *  at once, no entrance at all. `null`: not a dashboard, components keep their own motion. */
export type BuildState = 'in' | 'still' | null;

export function buildPath(path: string): string | null {
	const p = path.replace(/\/+$/, '') || '/';
	return (BUILD_PAGES as readonly string[]).includes(p) ? p : null;
}

/** The pure decision: a dashboard builds in only on its first visit this session, never on a
 *  view-tab change and never under reduced motion. */
export function buildFor(
	path: string,
	{ seen, reduced, tab }: { seen: boolean; reduced: boolean; tab: boolean }
): BuildState {
	if (!buildPath(path)) return null;
	return seen || reduced || tab ? 'still' : 'in';
}

/**
 * Called by a dashboard page while it starts (before its cards render): puts `data-build` on
 * `<html>` for the CSS in app.css and the chart components, marks the page seen for the
 * session, and settles to `still` after `BUILD_MS`. On a full page load app.html has already
 * decided before first paint, so this keeps that. Returns the clean-up for leaving the page.
 */
export function startBuild(path: string): () => void {
	if (typeof document === 'undefined') return () => {};
	const root = document.documentElement;
	const key = buildPath(path);
	if (!key) return () => {};
	if (root.dataset.buildKey !== key) {
		let seen = true;
		try {
			seen = !!sessionStorage.getItem(BUILD_SEEN + key);
			sessionStorage.setItem(BUILD_SEEN + key, '1');
		} catch {
			/* storage refused: treat as seen, nothing animates */
		}
		const state = buildFor(key, {
			seen,
			reduced: prefersReducedMotion(),
			tab: root.dataset.nav === 'tab'
		});
		root.dataset.build = state!;
		root.dataset.buildKey = key;
		root.dataset.buildAt = String(Date.now());
		if (state === 'in')
			setTimeout(() => {
				if (root.dataset.buildKey === key) root.dataset.build = 'still';
			}, BUILD_MS);
	}
	return () => {
		if (root.dataset.buildKey !== key) return;
		delete root.dataset.build;
		delete root.dataset.buildKey;
	};
}

/** The page's build state right now (for script motion such as `countUp`). */
export function buildState(): BuildState {
	if (typeof document === 'undefined') return null;
	const b = document.documentElement.dataset.build;
	return b === 'in' || b === 'still' ? b : null;
}

/** The build delay a node inherits from its card (`--bd`, set in app.css), in ms. */
export function buildDelay(node: Element): number {
	const v = getComputedStyle(node).getPropertyValue('--bd').trim();
	return v.endsWith('ms') ? parseFloat(v) || 0 : 0;
}
