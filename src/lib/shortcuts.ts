// The keyboard shortcut registry: the keys that work everywhere, and the rules every single key
// obeys. A page's own keys are added while it is open (page-keys.svelte.ts). A single key never
// fires while the person is typing, with a dialog, menu or panel in use, or with Ctrl, Cmd, Alt or
// (for a letter) Shift, and all of them can be switched off (single-keys.svelte.ts, WCAG 2.1.4).
// Everything a key does also has a visible control. docs/DESIGN.md "Keyboard shortcuts".

export type ShortcutId = 'search' | 'help' | 'close';

export type Shortcut = {
	id: ShortcutId;
	/** Alternatives, each a list of key caps shown together: [['/'], ['Ctrl', 'K']]. */
	keys: string[][];
	label: string;
};

export const SHORTCUTS: readonly Shortcut[] = [
	{
		id: 'search',
		keys: [['/'], ['Ctrl', 'K']],
		label: 'Search guides, Sundays and pages'
	},
	{ id: 'help', keys: [['?']], label: 'Show this list' },
	{ id: 'close', keys: [['Esc']], label: 'Close a panel, sheet or menu' }
];

/** One key of the page that is open. */
export type PageKey = {
	/** A single lower case letter, never `/` or `?`. */
	key: string;
	label: string;
	/** Returns false when there was nothing to do it to, and the key press is left alone. */
	run: () => unknown;
};

/** Is the key press going into something you type in? */
export function isTypingTarget(t: EventTarget | null): boolean {
	const el = t as { tagName?: string; isContentEditable?: boolean } | null;
	if (!el) return false;
	const tag = el.tagName;
	return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

/** Parts that take letters for themselves: a list you type ahead in, a player, a side panel. */
const OWN_KEYS =
	'dialog, [data-own-keys], [role="dialog"], [role="menu"], [role="listbox"], [role="combobox"], [role="textbox"], [role="application"], [role="tree"], [role="grid"], audio, video, iframe';
/** Anything lying over the page. A tooltip is not: it only follows the pointer. */
const OVER_PAGE = 'dialog[open], [aria-modal="true"], [popover]:popover-open:not([role="tooltip"])';

/** Where a key press lands, for `shortcutFor` and `pageKeyFor`. Browser only. */
export function keyContext(e: KeyboardEvent, single = true): KeyContext {
	const el = e.target instanceof Element ? e.target : null;
	return {
		typing: isTypingTarget(e.target),
		inDialog: Boolean(el?.closest(OWN_KEYS) || document.querySelector(OVER_PAGE)),
		single
	};
}

export type KeyLike = {
	key: string;
	ctrlKey: boolean;
	metaKey: boolean;
	altKey: boolean;
	shiftKey?: boolean;
	repeat?: boolean;
	isComposing?: boolean;
	defaultPrevented?: boolean;
};
export type KeyContext = {
	typing: boolean;
	inDialog: boolean;
	/** The person has single keys on (the default). */
	single?: boolean;
};

/** May this press be a single key at all? Shift is fine for a sign: `?` needs it. */
export function singleKeyAllowed(e: KeyLike, ctx: KeyContext): boolean {
	if (ctx.single === false || ctx.typing || ctx.inDialog) return false;
	if (e.ctrlKey || e.metaKey || e.altKey) return false;
	if (e.repeat || e.isComposing || e.defaultPrevented) return false;
	return !(e.shiftKey && /^[a-z]$/i.test(e.key));
}

/**
 * Which shortcut (if any) a key press is. Ctrl or Cmd + K always means search; a bare `/` or
 * `?` only where a single key is allowed. `close` is Esc, handled by the browser for dialogs and
 * popovers, so it is never returned here.
 */
export function shortcutFor(e: KeyLike, ctx: KeyContext): ShortcutId | null {
	if (e.altKey) return null;
	if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') return 'search';
	if (!singleKeyAllowed(e, ctx)) return null;
	if (e.key === '/') return 'search';
	if (e.key === '?') return 'help';
	return null;
}

/** Which of the open page's own keys (if any) a key press is. */
export function pageKeyFor(e: KeyLike, ctx: KeyContext, keys: readonly PageKey[]): PageKey | null {
	if (!singleKeyAllowed(e, ctx)) return null;
	const k = e.key.toLowerCase();
	return keys.find((p) => p.key === k) ?? null;
}
