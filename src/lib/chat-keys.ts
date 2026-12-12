// Keyboard mode for Chat (chat parity, package 3): the room list, the message list and the
// people list are each ONE Tab stop that arrow keys move through, and F6 jumps between the parts
// of the screen (room list, messages, message bar, people). The matching is pure so a spec pins it;
// `rove` is the small Svelte action that applies it to a list.

export type Region = 'rail' | 'messages' | 'composer' | 'members';

/** F6 visits the parts in this order; Shift+F6 goes the other way. */
export const REGIONS: readonly Region[] = ['rail', 'messages', 'composer', 'members'];

/** Where an arrow, Home or End key moves a row focus (never wraps: lists have ends). */
export function stepIndex(current: number, count: number, key: string): number {
	if (count <= 0) return -1;
	if (key === 'Home') return 0;
	if (key === 'End') return count - 1;
	if (key === 'ArrowDown') return Math.min(count - 1, current < 0 ? 0 : current + 1);
	if (key === 'ArrowUp') return Math.max(0, current < 0 ? 0 : current - 1);
	return current;
}

/**
 * The part F6 (dir 1) or Shift+F6 (dir -1) goes to next. Only parts that are on screen count; from
 * somewhere outside every part it starts at the first (or the last going back).
 */
export function nextRegion(
	from: Region | null,
	dir: 1 | -1,
	available: readonly Region[]
): Region | null {
	const live = REGIONS.filter((r) => available.includes(r));
	if (!live.length) return null;
	const at = from ? live.indexOf(from) : -1;
	if (at < 0) return dir > 0 ? live[0] : live[live.length - 1];
	return live[(at + dir + live.length) % live.length];
}

const shown = (el: HTMLElement) => el.getClientRects().length > 0;

/**
 * One Tab stop for a list. `items` selects the rows that arrow keys move between (the one that was
 * last focused, or the open one, holds tabindex 0; the rest -1). `extra` selects a row's own
 * buttons (a "+", a hide button): they leave the Tab order and ArrowRight reaches the one inside
 * the row's own `li` or heading, ArrowLeft comes back, so nothing a pointer can do is lost.
 */
export function rove(node: HTMLElement, opts: { items: string; extra?: string }) {
	let current: HTMLElement | null = null;
	const rows = () => [...node.querySelectorAll<HTMLElement>(opts.items)].filter(shown);
	const extras = () =>
		opts.extra ? [...node.querySelectorAll<HTMLElement>(opts.extra)] : ([] as HTMLElement[]);

	function sync() {
		const list = rows();
		if (!list.length) return;
		if (!current || !list.includes(current))
			current =
				list.find((r) => r.getAttribute('aria-current') === 'page') ??
				list.find((r) => r.getAttribute('tabindex') === '0') ??
				list[0];
		for (const r of list) r.tabIndex = r === current ? 0 : -1;
		for (const e of extras()) e.tabIndex = -1;
	}

	const home = (el: HTMLElement) => el.closest<HTMLElement>('li, .cat');
	function key(e: KeyboardEvent) {
		if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
		const t = e.target as HTMLElement;
		if (!node.contains(t)) return;
		const list = rows();
		const at = list.indexOf(t);
		if (at >= 0 && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
			e.preventDefault();
			const to = list[stepIndex(at, list.length, e.key)];
			current = to;
			sync();
			to?.focus();
			return;
		}
		if (e.key === 'ArrowRight' && at >= 0) {
			const mine = home(t);
			const btn = mine && extras().find((x) => mine.contains(x));
			if (btn) {
				e.preventDefault();
				btn.focus();
			}
			return;
		}
		if (e.key === 'ArrowLeft' && at < 0) {
			const mine = home(t);
			const row = mine && list.find((r) => mine.contains(r));
			if (row && extras().some((x) => x.contains(t))) {
				e.preventDefault();
				row.focus();
			}
		}
	}
	function focus(e: FocusEvent) {
		const t = e.target as HTMLElement;
		if (rows().includes(t) && current !== t) {
			current = t;
			sync();
		}
	}

	let queued = false;
	const later = () => {
		if (queued) return;
		queued = true;
		queueMicrotask(() => {
			queued = false;
			sync();
		});
	};
	const watch = new MutationObserver(later);
	watch.observe(node, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ['aria-current']
	});
	node.addEventListener('keydown', key);
	node.addEventListener('focusin', focus);
	sync();
	return {
		update(next: { items: string; extra?: string }) {
			opts = next;
			sync();
		},
		destroy() {
			watch.disconnect();
			node.removeEventListener('keydown', key);
			node.removeEventListener('focusin', focus);
		}
	};
}
