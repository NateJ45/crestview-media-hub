// Toasts: the short "Saved" / "Moved to Contacted. Undo" notes at the foot of the screen
// (docs/DESIGN.md "Feedback"). One store for the whole app; `Toast.svelte` in the root layout
// draws it. A toast stays 5 s, or 8 s when it has an Undo (a phone has no Ctrl Z); it pauses
// while hovered or focused, at most 3 show at once (the oldest goes), and an `undo` gives it
// an Undo button. An undo that throws turns into an error
// toast with the thrown words, so nothing fails silently.
// Keyboards (WCAG 2.2.1): the Undo button sits at the end of the tab order, so Ctrl+Z (Cmd+Z
// on a Mac) runs the newest Undo while one is showing and focus is not in a text field, and an
// undo toast raised from the keyboard says "Ctrl Z" beside Undo.

export type ToastTone = 'info' | 'ok' | 'error';

export interface ToastInput {
	message: string;
	tone?: ToastTone;
	/** Puts the action back. Throw (or reject) with plain words when it cannot. */
	undo?: () => Promise<void> | void;
	/** The undo button's word ("Undo"). */
	undoLabel?: string;
	/** Milliseconds before it goes; 0 keeps it until closed. */
	duration?: number;
	/** A plain follow-on action ("Choose which"): runs once, then the toast closes. Not an undo. */
	link?: { label: string; onclick: () => void };
}

export interface ToastItem {
	id: number;
	message: string;
	tone: ToastTone;
	undo?: () => Promise<void> | void;
	undoLabel: string;
	duration: number;
	/** The undo is running: its button shows busy. */
	busy: boolean;
	/** Raised by a keyboard action: the toast names the Ctrl+Z shortcut beside Undo. */
	keyboard: boolean;
	link?: { label: string; onclick: () => void };
}

export const TOAST_DURATION = 5000;
/** An undo toast raised from the keyboard: longer, as Undo is a reach by Tab. */
export const TOAST_KEYBOARD_DURATION = 8000;
/** Any toast with Undo stays this long on every input: a phone has no Ctrl Z (WCAG 2.2.1). */
export const TOAST_UNDO_DURATION = 8000;
export const TOAST_MAX = 3;
export const UNDO_FAILED = 'That could not be undone. Please try again.';

const NOT_TEXT = new Set([
	'button',
	'checkbox',
	'radio',
	'submit',
	'reset',
	'range',
	'color',
	'file'
]);

/**
 * Ctrl+Z or Cmd+Z (no Shift or Alt) with focus outside any text field, where the browser's own
 * undo of typing must keep working.
 */
export function isUndoShortcut(
	e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean },
	target: { tagName?: string; type?: string; isContentEditable?: boolean } | null
): boolean {
	if (e.key.toLowerCase() !== 'z' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey)
		return false;
	if (!target) return true;
	if (target.isContentEditable) return false;
	const tag = (target.tagName ?? '').toLowerCase();
	if (tag === 'textarea' || tag === 'select') return false;
	if (tag === 'input') return NOT_TEXT.has((target.type ?? 'text').toLowerCase());
	return true;
}

type Timer = { handle?: ReturnType<typeof setTimeout>; left: number; since: number };

export class Toasts {
	items = $state<ToastItem[]>([]);
	#next = 1;
	#timers = new Map<number, Timer>();
	/** What the person last used: Toast.svelte notes keydown and pointerdown on the window. */
	lastInput: 'keyboard' | 'pointer' = 'pointer';

	/** Show a toast; returns its id (for `dismiss`). */
	show(input: ToastInput): number {
		const id = this.#next++;
		const keyboard = !!input.undo && this.lastInput === 'keyboard';
		const duration = input.duration ?? TOAST_DURATION;
		const item: ToastItem = {
			id,
			message: input.message,
			tone: input.tone ?? 'info',
			undo: input.undo,
			undoLabel: input.undoLabel ?? 'Undo',
			duration: input.undo && duration > 0 ? Math.max(duration, TOAST_UNDO_DURATION) : duration,
			busy: false,
			keyboard,
			link: input.link
		};
		// The same words again (a second try that fails the same way) take the first one's place. Two
		// Undos never do: each takes back something of its own.
		const same = this.items.find((t) => t.message === item.message && !t.undo && !item.undo);
		if (same) this.dismiss(same.id);
		const kept = [...this.items, item];
		while (kept.length > TOAST_MAX) {
			const gone = kept.shift()!;
			this.#clear(gone.id);
		}
		this.items = kept;
		if (item.duration > 0) this.#start(id, item.duration);
		return id;
	}

	dismiss(id: number) {
		this.#clear(id);
		this.items = this.items.filter((t) => t.id !== id);
	}

	/** Hover or focus inside the toast: the clock stops. */
	pause(id: number) {
		const t = this.#timers.get(id);
		if (!t?.handle) return;
		clearTimeout(t.handle);
		t.handle = undefined;
		t.left = Math.max(0, t.left - (Date.now() - t.since));
	}

	/** Pointer or focus left: the clock carries on from where it stopped. */
	resume(id: number) {
		const t = this.#timers.get(id);
		if (!t || t.handle) return;
		this.#start(id, t.left);
	}

	/** Run the toast's undo; it closes on success and becomes an error toast on failure. */
	async undo(id: number) {
		const item = this.items.find((t) => t.id === id);
		if (!item?.undo || item.busy) return;
		this.pause(id);
		this.items = this.items.map((t) => (t.id === id ? { ...t, busy: true } : t));
		try {
			await item.undo();
			this.dismiss(id);
		} catch (e) {
			this.dismiss(id);
			this.show({
				message: e instanceof Error && e.message ? e.message : UNDO_FAILED,
				tone: 'error'
			});
		}
	}

	/** Ctrl+Z / Cmd+Z: run the newest Undo that is not already running. False when none shows. */
	undoNewest(): boolean {
		const item = this.items.findLast((t) => t.undo && !t.busy);
		if (!item) return false;
		void this.undo(item.id);
		return true;
	}

	clear() {
		for (const id of this.#timers.keys()) this.#clear(id);
		this.items = [];
	}

	#start(id: number, ms: number) {
		const t: Timer = this.#timers.get(id) ?? { left: ms, since: 0 };
		t.left = ms;
		t.since = Date.now();
		t.handle = setTimeout(() => this.dismiss(id), ms);
		this.#timers.set(id, t);
	}

	#clear(id: number) {
		const t = this.#timers.get(id);
		if (t?.handle) clearTimeout(t.handle);
		this.#timers.delete(id);
	}
}

export const toast = new Toasts();
