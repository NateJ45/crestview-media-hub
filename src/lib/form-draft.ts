// Words typed into a long form are kept on the device until they are sent (flow audit package 9,
// round 2 finding 8): a sign-in that runs out mid-form sends the person to sign in again, and the
// form they come back to still holds what they wrote.
//
// Only words (text boxes and one-line text fields), only for the person who typed them (the
// opaque mark in page data, src/lib/server/owner-mark.ts), only for a week, and never on a shared
// or booth computer: there the mark is null, nothing is written and anything left is removed.
// Sending the form, or signing out, removes them. Storage that refuses (private mode, full) is
// never an error.
import { toast } from './toast.svelte.js';

const PREFIX = 'cv-draft:';
export const DRAFT_KEEP_MS = 7 * 86_400_000;
export const DRAFT_BACK_WORDS = 'Your unsent words are back.';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export const draftKey = (owner: string, name: string) => `${PREFIX}${owner}:${name}`;

const store = (): Store | null => {
	try {
		return globalThis.localStorage ?? null;
	} catch {
		return null;
	}
};

export function readDraft(s: Store, key: string, now = Date.now()): Record<string, string> | null {
	try {
		const v = JSON.parse(s.getItem(key) ?? 'null') as {
			at?: number;
			fields?: Record<string, unknown>;
		} | null;
		if (!v?.fields || typeof v.at !== 'number' || now - v.at > DRAFT_KEEP_MS) {
			s.removeItem(key);
			return null;
		}
		return Object.fromEntries(
			Object.entries(v.fields).filter((e): e is [string, string] => typeof e[1] === 'string')
		);
	} catch {
		return null;
	}
}

/** Keeps the fields that have words; with none, removes the draft. */
export function writeDraft(
	s: Store,
	key: string,
	fields: Record<string, string>,
	now = Date.now()
): void {
	const kept = Object.fromEntries(Object.entries(fields).filter(([, v]) => v.trim()));
	try {
		if (Object.keys(kept).length) s.setItem(key, JSON.stringify({ at: now, fields: kept }));
		else s.removeItem(key);
	} catch {
		// Full or refused: the form still works, it just is not kept.
	}
}

/** Every draft on this device: signing out, and any visit on a shared computer. */
export function clearAllDrafts(s: Store | null = store()): void {
	if (!s) return;
	try {
		const keys: string[] = [];
		for (let i = 0; i < s.length; i++) {
			const k = s.key(i);
			if (k?.startsWith(PREFIX)) keys.push(k);
		}
		for (const k of keys) s.removeItem(k);
	} catch {
		// Nothing to clear if storage cannot be read.
	}
}

/** For a form whose words live in state (the news editor): what was kept, or null. */
export function loadDraft(owner: string | null | undefined, name: string) {
	const s = store();
	if (!s) return null;
	if (!owner) {
		clearAllDrafts(s);
		return null;
	}
	return readDraft(s, draftKey(owner, name));
}

export function saveDraft(
	owner: string | null | undefined,
	name: string,
	fields: Record<string, string>
) {
	const s = store();
	if (s && owner) writeDraft(s, draftKey(owner, name), fields);
}

/** After a successful send. */
export function clearDraft(owner: string | null | undefined, name: string): void {
	if (!owner) return;
	try {
		store()?.removeItem(draftKey(owner, name));
	} catch {
		// Refused: it expires on its own.
	}
}

export interface DraftOptions {
	/** Which form: one draft each ('problem', 'request', 'news:<slug>'). */
	name: string;
	/** `page.data.draftOwner`: null when signed out or on a shared computer. */
	owner: string | null | undefined;
}

type Field = HTMLInputElement | HTMLTextAreaElement;
const WORDS = 'textarea[name], input[name]:is([type="text"], [type="url"], :not([type]))';

/** `use:keepDraft={{ name, owner: page.data.draftOwner }}` on a form. */
export function keepDraft(node: HTMLElement, options: DraftOptions) {
	const s = store();
	if (!s) return {};
	if (!options.owner) {
		clearAllDrafts(s);
		return {};
	}
	const key = draftKey(options.owner, options.name);
	const fields = () =>
		[...node.querySelectorAll<Field>(WORDS)].filter(
			(f) => !f.closest('[data-no-draft]') && !f.readOnly && !f.disabled
		);

	// After the form's own state is set up, so a bound value is not put back over ours.
	const restore = () => {
		const draft = readDraft(s, key);
		if (!draft) return;
		let put = false;
		for (const f of fields()) {
			const v = draft[f.name];
			if (v === undefined || v === f.value) continue;
			f.value = v;
			f.dispatchEvent(new Event('input', { bubbles: true }));
			put = true;
		}
		// A form in a closed sheet fills quietly: the words are there when it opens.
		if (put && !node.closest('dialog:not([open])'))
			toast.show({ message: DRAFT_BACK_WORDS, tone: 'info' });
	};
	const save = () => writeDraft(s, key, Object.fromEntries(fields().map((f) => [f.name, f.value])));

	const timer = setTimeout(restore, 0);
	node.addEventListener('input', save);
	node.addEventListener('change', save);
	return {
		destroy() {
			clearTimeout(timer);
			node.removeEventListener('input', save);
			node.removeEventListener('change', save);
		}
	};
}
