// The hub's one context menu (DESIGN.md "Context menus"): the open menu, and the action a row
// wears. A page only describes its actions:
//
//   <a href={roomHref(r.id)} use:contextMenu={() => roomMenu(r)}>
//
// Right-click, the menu key or Shift+F10 opens `ui/ContextMenu` at the pointer or the focused
// item; a long press opens the same list as the one `Sheet`. The browser keeps its own menu
// where `keepsNative` says so (Shift held, a field, selected text, a link or picture inside
// the row) and whenever the row has nothing to offer.
import { browser } from '$app/env';
import {
	isMenuKey,
	keepsNative,
	linkItems,
	menuGroups,
	type CtxItem,
	type CtxSpec
} from '#lib/context-menu.js';
import { overlays } from '#lib/overlays.svelte.js';
import { toast } from '#lib/toast.svelte.js';
import { linkLabel, takesLinkMenu } from '#lib/context-menu.js';

export type { CtxItem, CtxSpec };

type Build = (node: HTMLElement) => CtxSpec | null | undefined;
export type CtxOptions =
	| Build
	| {
			items: Build;
			/** The row's links are its own (a card that is all links). A string names the one
			 *  address that is the row's own (a table row with its name link inside): any other
			 *  link in the row keeps the browser's menu. */
			links?: boolean | string;
			/** The row's pictures are its own (a library tile). */
			media?: boolean;
			/** false: leave touch alone (the row already has its own long press). */
			touch?: boolean;
	  };

interface OpenMenu {
	label: string;
	groups: CtxItem[][];
	x: number;
	y: number;
	/** Opened from the keyboard: focus starts on the first item. */
	keyboard: boolean;
	/** Touch or a narrow window: drawn as the Sheet. */
	sheet: boolean;
	/** Counts opens, so the host re-places a menu opened while another was up. */
	n: number;
}

const LONG_PRESS_MS = 450;
const DRAG_PX = 8;
const EDITABLE =
	'input, textarea, select, [contenteditable=""], [contenteditable="true"], .ProseMirror';

class Ctx {
	current = $state<OpenMenu | null>(null);
	#back: HTMLElement | null = null;
	/** The row it opened on: a scroll that moves this row closes the menu. */
	origin: HTMLElement | null = null;
	#n = 0;

	open(
		spec: CtxSpec,
		at: { x: number; y: number; keyboard?: boolean; sheet?: boolean; origin?: HTMLElement }
	) {
		const groups = menuGroups(spec);
		if (!groups.length) return false;
		const active = document.activeElement;
		if (!this.current) {
			this.#back = active instanceof HTMLElement && active !== document.body ? active : null;
		}
		this.origin = at.origin ?? null;
		this.current = {
			label: spec.label,
			groups,
			x: at.x,
			y: at.y,
			keyboard: !!at.keyboard,
			sheet: !!at.sheet,
			n: ++this.#n
		};
		overlays.menu = true;
		return true;
	}

	/** Close, and put focus back on the item it opened from. */
	close() {
		if (!this.current) return;
		this.current = null;
		this.origin = null;
		overlays.menu = false;
		const back = this.#back;
		this.#back = null;
		if (back?.isConnected) back.focus({ preventScroll: true });
	}
}

export const ctx = new Ctx();

/** "Open in new tab" and "Copy link" for a row that is a link, with the toast. */
export function linkGroup(href: string): CtxItem[] {
	return linkItems(href, (url) => void copyText(url, 'Link copied.'), location.origin);
}

/** The menu of a row that is only a link (a nav item, a pinned place): open it, open it in a
 *  new tab, copy its link. `more` adds the row's own actions as further groups. */
export function linkMenu(label: string, href: string, ...more: CtxSpec['groups']): CtxSpec {
	return {
		label,
		groups: [[{ label: 'Open', icon: 'arrow-right', href }, ...linkGroup(href)], ...more]
	};
}

/** The probe every hub-wide handler shares: what the browser must keep. */
export function nativeFacts(e: MouseEvent) {
	const el = e.target instanceof Element ? e.target : null;
	const sel = window.getSelection();
	return {
		el,
		shift: e.shiftKey,
		coarse: coarse(),
		editable: !!el?.closest(EDITABLE),
		onSelection: !!el && !!sel && !sel.isCollapsed && sel.containsNode(el, true),
		media: isMedia(el),
		optedOut: !!el?.closest('[data-no-ctx]')
	};
}

/** Where a menu opens for this event: at the pointer, or under `el` when the keyboard asked. */
export function menuPoint(e: MouseEvent, el: Element) {
	if (e.clientX !== 0 || e.clientY !== 0) return { x: e.clientX, y: e.clientY, keyboard: false };
	const r = el.getBoundingClientRect();
	return { x: r.left + Math.min(r.width / 2, 24), y: r.bottom, keyboard: true }; // raw-ok: px offset under the item
}

/**
 * The hub-wide link rule (DESIGN.md "Context menus"): a right-click no row took, on a link to a
 * hub page, opens the link menu. Called by the host on the window, after every row has had its
 * turn. Returns true when it opened.
 */
export function linkFallback(e: MouseEvent): boolean {
	if (e.defaultPrevented) return false;
	const f = nativeFacts(e);
	const a = f.el?.closest<HTMLAnchorElement>('a[href]');
	if (!a) return false;
	const raw = a.getAttribute('href') ?? '';
	const beside = Array.from(a.parentElement?.childNodes ?? []).some(
		(n) => n.nodeType === Node.TEXT_NODE && !!n.textContent?.trim()
	);
	const ok = takesLinkMenu({
		...f,
		inApp: a.origin === location.origin && raw.startsWith('/') && !raw.startsWith('//'),
		leaves: a.hasAttribute('download') || a.target === '_blank',
		inSentence: beside
	});
	if (!ok) return false;
	const spec = linkMenu(linkLabel(a.getAttribute('aria-label'), a.textContent), raw);
	if (!ctx.open(spec, { ...menuPoint(e, a), sheet: narrow(), origin: a })) return false;
	e.preventDefault();
	return true;
}

/** Copy, and say so (or say it could not be done). */
export async function copyText(text: string, done = 'Copied.') {
	try {
		await navigator.clipboard.writeText(text);
		toast.show({ message: done, tone: 'ok' });
	} catch {
		toast.show({ message: 'That could not be copied.', tone: 'error' });
	}
}

/** A picture the browser should keep its own menu on ("Save image as"). A person's face in an
 *  avatar is not one: it stands for the person, so their row's menu opens there too. */
const isMedia = (el: Element | null) => {
	const m = el?.closest('img, video, audio, canvas, picture');
	return !!m && !m.hasAttribute('data-ctx-face');
};

const narrow = () => window.matchMedia('(pointer: coarse), (max-width: 639px)').matches;
const coarse = () => window.matchMedia('(pointer: coarse)').matches;

export function contextMenu(node: HTMLElement, options: CtxOptions) {
	if (!browser) return {};
	let opts = options;
	const cfg = () => (typeof opts === 'function' ? { items: opts } : opts);
	let keyAt = 0;
	let pressAt = 0;

	function native(target: EventTarget | null, shift: boolean) {
		const el = target instanceof Element ? target : null;
		const c = cfg();
		const link = el?.closest('a[href]');
		const sel = window.getSelection();
		return keepsNative({
			shift,
			editable: !!el?.closest(EDITABLE),
			onSelection: !!el && !!sel && !sel.isCollapsed && sel.containsNode(el, true),
			innerLink:
				!!link &&
				link !== node &&
				node.contains(link) &&
				c.links !== true &&
				link.getAttribute('href') !== c.links,
			media: isMedia(el),
			ownsMedia: !!c.media
		});
	}

	function oncontext(e: MouseEvent) {
		// Ours is already up from the key or the long press that caused this event.
		const now = Date.now();
		if (now - keyAt < 150 || now - pressAt < 700) return e.preventDefault(); // raw-ok: ms, not a style
		const touch = coarse();
		if (touch && cfg().touch === false) return;
		if (native(e.target, e.shiftKey)) return;
		const spec = cfg().items(node);
		if (!spec) return;
		cancel();
		let { clientX: x, clientY: y } = e;
		const keyboard = x === 0 && y === 0;
		if (keyboard) ({ x, y } = anchor());
		if (ctx.open(spec, { x, y, keyboard, sheet: touch || narrow(), origin: node })) {
			e.preventDefault();
			e.stopPropagation();
		}
	}

	/** Under the focused item, a little in from its left edge. */
	function anchor() {
		const el = document.activeElement instanceof HTMLElement ? document.activeElement : node;
		const r = (node.contains(el) ? el : node).getBoundingClientRect();
		return { x: r.left + Math.min(r.width / 2, 24), y: r.bottom - Math.min(r.height / 2, 6) }; // raw-ok: px offsets, not a style
	}

	function onkey(e: KeyboardEvent) {
		if (!isMenuKey(e) || native(e.target, false)) return;
		const spec = cfg().items(node);
		if (!spec) return;
		if (ctx.open(spec, { ...anchor(), keyboard: true, sheet: narrow(), origin: node })) {
			keyAt = Date.now();
			e.preventDefault();
			e.stopPropagation();
		}
	}

	// ---------- long press (touch): the same list, as a sheet ----------
	let timer: ReturnType<typeof setTimeout> | undefined;
	let start = { x: 0, y: 0 };
	const cancel = () => clearTimeout(timer);
	// A phone's own long press on a link starts a drag (iOS, Android) or selects the words, and
	// either one takes the gesture away before our time is up. So the row's links and pictures
	// are not draggable under a finger, and the press is timed from the touch events, which a
	// drag never starts on; a mouse and a pen keep their drag.
	const touches = 'ontouchstart' in window;
	function calm(target: EventTarget | null) {
		const el = target instanceof Element ? target.closest<HTMLElement>('a, img') : null;
		if (el && node.contains(el)) el.draggable = false;
		if (node instanceof HTMLAnchorElement) node.draggable = false;
	}
	function ondown(e: PointerEvent) {
		if (touches || e.pointerType !== 'touch') return;
		press(e.target, e.clientX, e.clientY);
	}
	function ontouch(e: TouchEvent) {
		if (e.touches.length !== 1) return cancel();
		press(e.target, e.touches[0].clientX, e.touches[0].clientY);
	}
	function ontouchmove(e: TouchEvent) {
		const t = e.touches[0];
		if (t && Math.hypot(t.clientX - start.x, t.clientY - start.y) > DRAG_PX) cancel();
	}
	function press(target: EventTarget | null, x: number, y: number) {
		cancel();
		if (cfg().touch === false || native(target, false)) return;
		calm(target);
		start = { x, y };
		timer = setTimeout(() => {
			const spec = cfg().items(node);
			if (!spec || !ctx.open(spec, { ...start, sheet: true, origin: node })) return;
			pressAt = Date.now();
			// The finger lifting must not follow the row's link, nor count as a tap on the sheet's
			// backdrop (the sheet is under the finger by then), so the click is caught at the window.
			window.addEventListener('click', swallow, { capture: true, once: true });
			const lift = () =>
				setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 400); // raw-ok: ms, not a style
			window.addEventListener('pointerup', lift, { capture: true, once: true });
			window.addEventListener('pointercancel', lift, { capture: true, once: true });
			window.addEventListener('touchend', lift, { capture: true, once: true });
			window.addEventListener('touchcancel', lift, { capture: true, once: true });
		}, LONG_PRESS_MS);
	}
	function onmove(e: PointerEvent) {
		if (touches) return;
		if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > DRAG_PX) cancel();
	}
	// With touch events the pointer's own cancel is not the finger leaving (the browser sends it
	// when it thinks about a drag or a scroll): only the touch ending or moving stops the press.
	const pointerOff = () => {
		if (!touches) cancel();
	};
	function swallow(e: Event) {
		e.preventDefault();
		e.stopPropagation();
	}

	// Marks the row for the browser check (`scripts/context-menu-check.mjs`).
	node.dataset.ctx = '';
	node.addEventListener('contextmenu', oncontext);
	node.addEventListener('keydown', onkey);
	node.addEventListener('pointerdown', ondown);
	node.addEventListener('pointermove', onmove);
	node.addEventListener('pointerup', pointerOff);
	node.addEventListener('pointercancel', pointerOff);
	node.addEventListener('pointerleave', pointerOff);
	node.addEventListener('touchstart', ontouch, { passive: true });
	node.addEventListener('touchmove', ontouchmove, { passive: true });
	node.addEventListener('touchend', cancel);
	node.addEventListener('touchcancel', cancel);
	if (cfg().touch !== false) {
		node.style.setProperty('-webkit-touch-callout', 'none');
		// Under a finger the row's words are not selected by the press (a mouse still selects).
		if (coarse()) {
			node.style.setProperty('-webkit-user-select', 'none');
			node.style.setProperty('user-select', 'none');
		}
	}

	return {
		update(next: CtxOptions) {
			opts = next;
		},
		destroy() {
			cancel();
			node.removeEventListener('contextmenu', oncontext);
			node.removeEventListener('keydown', onkey);
			node.removeEventListener('pointerdown', ondown);
			node.removeEventListener('pointermove', onmove);
			node.removeEventListener('pointerup', pointerOff);
			node.removeEventListener('pointercancel', pointerOff);
			node.removeEventListener('pointerleave', pointerOff);
			node.removeEventListener('touchstart', ontouch);
			node.removeEventListener('touchmove', ontouchmove);
			node.removeEventListener('touchend', cancel);
			node.removeEventListener('touchcancel', cancel);
		}
	};
}

/** `contextMenu` only when a shared component was given a menu (ListRow `menu`, search
 *  `rowmenu`): without one the row is left alone, so the hub's link menu and the phone's own
 *  long press stay exactly as they were. */
export function optionalMenu(node: HTMLElement, build: Build | undefined) {
	return build ? contextMenu(node, build) : {};
}
