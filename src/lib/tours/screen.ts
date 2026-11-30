// Reading the screen: finding a step's target, and what a tour must never appear over.
// Browser only.
import { toast } from '#lib/toast.svelte.js';
import type { Rect, Screen } from './place.js';

/** The tour's own parts, so they never count as "something is open". */
export const OWN = '[data-tour-own]';

function visible(el: HTMLElement): boolean {
	const r = el.getBoundingClientRect();
	if (r.width < 2 || r.height < 2) return false;
	// Off to the side for good (a closed drawer): not something we can point at.
	if (!el.checkVisibility({ visibilityProperty: true })) return false;
	return !el.closest('[hidden], [inert]');
}

/** The first element on screen with this key. Several widths may carry the same key. */
export function findTarget(key: string): HTMLElement | null {
	for (const el of document.querySelectorAll<HTMLElement>(`[data-tour~="${CSS.escape(key)}"]`)) {
		if (visible(el)) return el;
	}
	return null;
}

export const rectOf = (el: Element): Rect => {
	const r = el.getBoundingClientRect();
	return { x: r.x, y: r.y, w: r.width, h: r.height };
};

/** A dialog or sheet the person (or the hub) has open. */
export const dialogOpen = () => !!document.querySelector(`dialog[open]:not(${OWN})`);

/** Something else has the person's attention: a dialog, a menu, a toast, a moment card. */
export function busyScreen(): boolean {
	return (
		dialogOpen() ||
		toast.items.length > 0 ||
		!!document.querySelector('[data-tour-blocker], [popover="auto"]:popover-open')
	);
}

/** The tour invitation card is on screen: a tip waits for it to go. */
export const offerShowing = () => !!document.querySelector('[data-tour-offer]');

/** Headers and controls a tip must not land on, as rects (the target itself left out). */
export function contentRects(target: Element): Rect[] {
	const out: Rect[] = [];
	const sel =
		'h1, h2, h3, legend, button, a[href], input, select, textarea, summary, [role="tab"], [role="button"]';
	for (const el of document.querySelectorAll<HTMLElement>(sel)) {
		if (el.closest(OWN) || target.contains(el) || el.contains(target)) continue;
		if (!visible(el)) continue;
		out.push(rectOf(el));
	}
	return out;
}

/** A service is being called on this screen. */
export const onAir = () => !!document.querySelector('[data-tour-quiet]');

/** What the sticky rail and the phone tab bar take from the window. */
export function screenNow(): Screen {
	const w = document.documentElement.clientWidth;
	const h = window.innerHeight;
	let top = 0;
	let bottom = 0;
	const rail = document.querySelector<HTMLElement>('[data-tour-inset="top"]');
	if (rail && getComputedStyle(rail).position === 'sticky') {
		top = Math.max(0, rail.getBoundingClientRect().bottom);
	}
	const bar = document.querySelector<HTMLElement>('[data-tour-inset="bottom"]');
	if (bar && visible(bar)) bottom = Math.max(0, h - bar.getBoundingClientRect().top);
	return { w, h, top, bottom };
}

/** Inside the rail, the tab bar or the sidebar: scrolling the page does not move it. */
export function inChrome(el: Element) {
	const frame = el.closest<HTMLElement>('[data-tour-inset], [data-tour-chrome]');
	if (!frame) return false;
	const at = getComputedStyle(frame).position;
	return at === 'sticky' || at === 'fixed';
}

/** What a screen reader is told is lit. */
export function nameOf(el: HTMLElement): string {
	const label =
		el.getAttribute('aria-label') ??
		el.querySelector('h1, h2, h3, legend, caption')?.textContent ??
		el.textContent ??
		'';
	return label.replace(/\s+/g, ' ').trim().slice(0, 60);
}
