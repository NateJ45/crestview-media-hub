// Autosaved drafts for the guide editor. A draft lives in localStorage under a key made from
// the page id and the page's updatedAt when the editor opened, so a draft only ever belongs
// to the version it was started from: once someone saves, the old key no longer matches.

export interface DraftFields {
	title: string;
	summary: string;
	area: string;
	jobs: string[];
	/** One phrase per line, as typed. */
	symptoms: string;
	ask: string;
	body: string;
	/** Only used when creating a page. */
	slug: string;
	parentId: string;
	note: string;
}

export interface Draft extends DraftFields {
	/** When it was written, ms since 1970. */
	savedAt: number;
}

/** The slice of localStorage the helpers use, so tests can pass a plain object. */
export interface DraftStore {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
	readonly length: number;
	key(index: number): string | null;
}

const PREFIX = 'wiki-draft:';

/** `pageId` is the page's id, or 'new' for a page not saved yet. */
export const draftKey = (pageId: string, baseUpdatedAt: string): string =>
	`${PREFIX}${pageId}:${baseUpdatedAt}`;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** A stored draft, or null when it is missing or not shaped like one. */
export function parseDraft(raw: string | null): Draft | null {
	if (!raw) return null;
	try {
		const d = JSON.parse(raw) as Record<string, unknown>;
		if (!d || typeof d !== 'object' || typeof d.savedAt !== 'number') return null;
		return {
			title: str(d.title),
			summary: str(d.summary),
			area: str(d.area),
			jobs: Array.isArray(d.jobs) ? d.jobs.filter((j): j is string => typeof j === 'string') : [],
			symptoms: str(d.symptoms),
			ask: str(d.ask),
			body: str(d.body),
			slug: str(d.slug),
			parentId: str(d.parentId),
			note: str(d.note),
			savedAt: d.savedAt
		};
	} catch {
		return null;
	}
}

const norm = (s: string) => s.replace(/\r\n?/g, '\n').trim();
const sameJobs = (a: string[], b: string[]) =>
	a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');

/** Do the two sets of fields say the same thing? (Ignores the change note and where it goes.) */
export function sameContent(a: DraftFields, b: DraftFields): boolean {
	return (
		norm(a.title) === norm(b.title) &&
		norm(a.summary) === norm(b.summary) &&
		a.area === b.area &&
		sameJobs(a.jobs, b.jobs) &&
		norm(a.symptoms) === norm(b.symptoms) &&
		norm(a.ask) === norm(b.ask) &&
		norm(a.body) === norm(b.body)
	);
}

/** Is a draft worth offering back: it exists and differs from what is saved. */
export function draftIsFresh(draft: Draft | null, saved: DraftFields): draft is Draft {
	return !!draft && !sameContent(draft, saved);
}

export function writeDraft(
	store: DraftStore,
	key: string,
	fields: DraftFields,
	now = Date.now()
): boolean {
	try {
		store.setItem(key, JSON.stringify({ ...fields, savedAt: now }));
		return true;
	} catch {
		return false;
	}
}

export function readDraft(store: DraftStore, key: string): Draft | null {
	try {
		return parseDraft(store.getItem(key));
	} catch {
		return null;
	}
}

/**
 * The newest draft of a page under any base version. A draft under another key was started
 * from an older version of the guide, which the editor says so the person checks it first.
 */
export function latestDraft(
	store: DraftStore,
	pageId: string,
	currentKey: string
): { draft: Draft; olderVersion: boolean } | null {
	try {
		const mine = `${PREFIX}${pageId}:`;
		let best: { draft: Draft; key: string } | null = null;
		for (let i = 0; i < store.length; i++) {
			const k = store.key(i);
			if (!k || !k.startsWith(mine)) continue;
			const draft = parseDraft(store.getItem(k));
			if (draft && (!best || draft.savedAt > best.draft.savedAt)) best = { draft, key: k };
		}
		return best ? { draft: best.draft, olderVersion: best.key !== currentKey } : null;
	} catch {
		return null;
	}
}

/** Remove this page's drafts, except the one under `keepKey` (pass '' to remove them all). */
export function pruneDrafts(store: DraftStore, pageId: string, keepKey = ''): void {
	try {
		const mine = `${PREFIX}${pageId}:`;
		const doomed: string[] = [];
		for (let i = 0; i < store.length; i++) {
			const k = store.key(i);
			if (k && k.startsWith(mine) && k !== keepKey) doomed.push(k);
		}
		doomed.forEach((k) => store.removeItem(k));
	} catch {
		/* a blocked store just means no drafts */
	}
}

/**
 * Which editing session a page belongs to: the guide's id, or 'new'. The editor is rebuilt
 * whenever this changes. Without that, creating a guide redirects from /new to /<id> and
 * SvelteKit keeps the same component, so its "saved" copy stays empty and the bar claims
 * "Changes not saved yet" straight after the save.
 */
export const editorKey = (page: { id: string } | null | undefined): string => page?.id ?? 'new';

/**
 * The ids of guides that have a draft in this browser (any base version), for the guides tree's
 * "Unsaved draft on this device" chip. A new guide not created yet ('new') is not a row.
 */
export function pageIdsWithDrafts(store: DraftStore): Set<string> {
	const out = new Set<string>();
	try {
		for (let i = 0; i < store.length; i++) {
			const k = store.key(i);
			if (!k || !k.startsWith(PREFIX)) continue;
			// `wiki-draft:<id>:<ISO stamp>`: ids have no colon, the stamp does.
			const id = k.slice(PREFIX.length).split(':')[0];
			if (id && id !== 'new' && parseDraft(store.getItem(k))) out.add(id);
		}
	} catch {
		/* a blocked store just means no chips */
	}
	return out;
}
