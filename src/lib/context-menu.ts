// The rules behind the hub's one context menu (DESIGN.md "Context menus"): what an item is,
// when the browser keeps its own menu, where ours opens, and how the keys move through it.
// Pure data in and out, so it is tested without a browser; `ui/context-menu.svelte.ts` holds
// the open menu and the `use:contextMenu` action, `ui/ContextMenu.svelte` draws it.
import type { ComponentProps } from 'svelte';
import type Icon from './components/Icon.svelte';

type IconName = ComponentProps<typeof Icon>['name'];

export interface CtxItem {
	label: string;
	icon?: IconName;
	/** Runs after the menu has closed and focus is back on the row. */
	onselect?: () => void | Promise<void>;
	/** Instead of `onselect`: go there (the row's own destination). */
	href?: string;
	/** With `href`: open it in a new tab. */
	newTab?: boolean;
	/** A key that does the same thing on this screen ("R", "Ctrl K"). Only ever a real one. */
	hint?: string;
	/** Shown but off, with the reason in plain words ("Nothing to copy"). */
	disabled?: string;
	/** Removing or giving something up: drawn apart, at the end. */
	danger?: boolean;
	/** A switch that is on now (Muted, Saved): ticked and said aloud. */
	checked?: boolean;
	/** A quick reaction: drawn as the emoji alone, in a row with the other items of its group
	 *  (every item of a group has `emoji` or `row`). `label` is still its name ("React with 👍"). */
	emoji?: string;
	/** With `emoji`: an icon-only button in the same row (the "more reactions" one). */
	row?: boolean;
}

type Maybe<T> = T | null | false | undefined;

export interface CtxSpec {
	/** What the menu is about, said to a screen reader and the sheet's title ("Leslie"). */
	label: string;
	/** Groups in order, a hairline between them. Falsy items and empty groups are dropped, so
	 *  a page writes `mayHide && { ... }` and never shows something it would refuse. */
	groups: Maybe<Maybe<CtxItem>[]>[];
}

/** What is drawn: the groups cleaned up, every danger item moved into one last group. */
export function menuGroups(spec: CtxSpec): CtxItem[][] {
	const safe: CtxItem[][] = [];
	const danger: CtxItem[] = [];
	for (const g of spec.groups) {
		if (!g) continue;
		const keep: CtxItem[] = [];
		for (const it of g) {
			if (!it) continue;
			if (it.danger) danger.push(it);
			else keep.push(it);
		}
		if (keep.length) safe.push(keep);
	}
	if (danger.length) safe.push(danger);
	return safe;
}

/** "Open in new tab" and "Copy link" for anything that is a link: ours replaces the browser's
 *  menu there, so these two must not be lost. `copy` is given the absolute address. */
export function linkItems(href: string, copy: (url: string) => void, origin: string): CtxItem[] {
	return [
		{ label: 'Open in new tab', icon: 'external', href, newTab: true },
		{ label: 'Copy link', icon: 'link', onselect: () => copy(new URL(href, origin).href) }
	];
}

// ---------- when the browser keeps its own menu ----------

/** What the action can see about a right-click or a menu key, read from the event. */
export interface CtxProbe {
	/** Shift was held with the right-click: the person asked for the browser's menu. */
	shift: boolean;
	/** The target is (or is inside) a field, select or editor. */
	editable: boolean;
	/** Text is selected and the click landed on it: copy and search must still work. */
	onSelection: boolean;
	/** The target is a link INSIDE the row (in a message's words), not the row itself. */
	innerLink: boolean;
	/** The target is a picture, video or sound inside the row. */
	media: boolean;
	/** The row said its pictures are its own (a library tile): `media` no longer keeps native. */
	ownsMedia: boolean;
}

/** True: leave the browser's menu alone. */
export function keepsNative(p: CtxProbe): boolean {
	if (p.shift || p.editable || p.onSelection || p.innerLink) return true;
	return p.media && !p.ownsMedia;
}

/** What the hub-wide link rule knows about a right-click that no row took. */
export interface LinkProbe {
	shift: boolean;
	/** A touch screen. A long press on a hub link opens ours there too (2026-12-05: an Android
	 *  phone's own list offers "Download link" and "Open in Chrome", which is not the app's). */
	coarse: boolean;
	/** The link goes to a page of the hub (same origin, a path), not a file or another site. */
	inApp: boolean;
	/** It downloads, or opens in a new tab on purpose (a file, a PDF, a calendar feed). */
	leaves: boolean;
	editable: boolean;
	onSelection: boolean;
	/** The click landed on a picture or video inside the link. */
	media: boolean;
	/** The link sits in a sentence (words beside it in the same element): reading, not a row. */
	inSentence: boolean;
	/** It is inside a place that takes no menu (`data-no-ctx`: a live run, the checklist). */
	optedOut: boolean;
}

/** True: this link gets the hub's link menu (open, new tab, copy link). Anything else keeps
 *  the browser's. Every nav item, tab, row, card and name that is a link passes; a link in a
 *  paragraph, a download and a picture do not. */
export function takesLinkMenu(p: LinkProbe): boolean {
	if (p.shift || p.optedOut || p.editable || p.onSelection) return false;
	return p.inApp && !p.leaves && !p.media && !p.inSentence;
}

/** A link's name for its menu: its label or its words, on one line, never long. */
export function linkLabel(aria: string | null, text: string | null): string {
	const words = (aria || text || '').replace(/\s+/g, ' ').trim();
	if (!words) return 'This link';
	return words.length > 60 ? `${words.slice(0, 57).trimEnd()}...` : words; // raw-ok: characters, not a style
}

// ---------- where it opens ----------

export interface Box {
	width: number;
	height: number;
}

/** Top-left for a menu of `size` opened at a point, kept `gap` inside the window. It opens
 *  down and to the right of the pointer, and flips to the other side of the pointer (never
 *  under it) when it would not fit; a menu taller or wider than the window pins to the gap. */
export function placeAt(
	point: { x: number; y: number },
	size: Box,
	view: Box,
	gap = 8
): { left: number; top: number; originX: 'left' | 'right'; originY: 'top' | 'bottom' } {
	const flipX = point.x + size.width + gap > view.width && point.x - size.width >= gap;
	const flipY = point.y + size.height + gap > view.height && point.y - size.height >= gap;
	const clamp = (v: number, max: number) => Math.max(gap, Math.min(v, max));
	return {
		left: clamp(flipX ? point.x - size.width : point.x, view.width - size.width - gap),
		top: clamp(flipY ? point.y - size.height : point.y, view.height - size.height - gap),
		originX: flipX ? 'right' : 'left',
		originY: flipY ? 'bottom' : 'top'
	};
}

// ---------- the keys ----------

/** Milliseconds a run of typed letters stays one search. */
export const TYPEAHEAD_MS = 600;

/** The item a key moves focus to, or null when the key is not a moving key. Arrows wrap, Home
 *  and End jump; off items are still stopped on, so their reason can be read. */
export function stepIndex(key: string, from: number, count: number): number | null {
	if (count === 0) return null;
	if (key === 'ArrowDown') return from < 0 ? 0 : (from + 1) % count;
	if (key === 'ArrowUp') return from < 0 ? count - 1 : (from - 1 + count) % count;
	if (key === 'Home' || key === 'PageUp') return 0;
	if (key === 'End' || key === 'PageDown') return count - 1;
	return null;
}

/** Type-ahead: the next item whose label starts with what was typed. One letter typed again
 *  walks through the items that start with it; a longer run stays on the item while it fits. */
export function typeahead(labels: string[], typed: string, from: number): number | null {
	const q = typed.toLowerCase();
	if (!q || !labels.length) return null;
	const same = [...q].every((c) => c === q[0]);
	const starts = (i: number, s: string) => labels[i].toLowerCase().startsWith(s);
	if (!same && from >= 0 && starts(from, q)) return from;
	const needle = same ? q[0] : q;
	for (let n = 1; n <= labels.length; n++) {
		const i = (Math.max(from, -1) + n) % labels.length;
		if (starts(i, needle)) return i;
	}
	return null;
}

/** The menu key, or Shift+F10: open the menu at the focused item. */
export const isMenuKey = (e: { key: string; shiftKey: boolean }) =>
	e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey);
