// The keyboard shortcut registry: one list, read by the help sheet (`?`) and by the handlers.
// A shortcut that is not typing a character never fires while the person is in a field, and
// every shortcut action also exists as a visible control (search button, the sidebar), so no
// one has to know them. docs/DESIGN.md "Keyboard shortcuts".

export type ShortcutId = 'search' | 'help' | 'close' | 'next' | 'prev';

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
	// Only where a record sits in a list (ui/ListPane); its Previous / Next bar and the pane's
	// rows are the visible controls.
	{ id: 'next', keys: [['J']], label: 'Next person, job or picture in the list' },
	{ id: 'prev', keys: [['K']], label: 'Previous person, job or picture in the list' },
	{ id: 'close', keys: [['Esc']], label: 'Close a panel, sheet or menu' }
];

/** Is the key press going into something you type in? */
export function isTypingTarget(t: EventTarget | null): boolean {
	const el = t as { tagName?: string; isContentEditable?: boolean } | null;
	if (!el) return false;
	const tag = el.tagName;
	return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

export type KeyLike = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean };

/**
 * Which shortcut (if any) a key press is. Ctrl or Cmd + K always means search; a bare `/` or
 * `?` only when the person is not typing in a field and no dialog has the focus. `close` is
 * Esc, handled by the browser for dialogs and popovers, so it is never returned here.
 */
export function shortcutFor(
	e: KeyLike,
	ctx: { typing: boolean; inDialog: boolean }
): ShortcutId | null {
	if (e.altKey) return null;
	if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') return 'search';
	if (e.ctrlKey || e.metaKey) return null;
	if (ctx.typing || ctx.inDialog) return null;
	if (e.key === '/') return 'search';
	if (e.key === '?') return 'help';
	if (e.key === 'j' || e.key === 'J') return 'next';
	if (e.key === 'k' || e.key === 'K') return 'prev';
	return null;
}
