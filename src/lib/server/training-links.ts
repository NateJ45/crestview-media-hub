// Training links in D1: documents of kind `links`, one per list (src/lib/training-links.ts
// has the lists, the fields and the checks). Readers get `getTrainingLinks`, the published
// lists over the code defaults; it never throws and never returns an empty list, so a screen
// is never empty. Editing has a draft and Publish, like the other kinds; items are archived
// inside the list, never deleted.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'training.edit').
import {
	DEFAULT_LINKS,
	LINKS_KIND,
	LINK_LISTS,
	defaultItems,
	linkList,
	readLinkItems,
	resolveLinks,
	type LinkItem,
	type LinkListKey,
	type TrainingLinks
} from '#lib/training-links.js';
import {
	BUILT_IN_NOTE,
	archive,
	unarchive,
	createDocument,
	getBySlug,
	publish,
	restore,
	saveDraft,
	type Doc,
	type DocProblem,
	type DocResult
} from './documents.js';

/** What the screens use: the published lists over the defaults. Never throws. */
export async function getTrainingLinks(db: D1Database): Promise<TrainingLinks> {
	try {
		const { results } = await db
			.prepare(
				`SELECT slug, published_meta AS meta FROM documents WHERE kind = ? AND status = 'published'`
			)
			.bind(LINKS_KIND)
			.all<{ slug: string; meta: string | null }>();
		const metas: Partial<Record<LinkListKey, unknown>> = {};
		for (const r of results) {
			const def = LINK_LISTS.find((l) => l.slug === r.slug);
			if (!def || !r.meta) continue;
			try {
				metas[def.key] = JSON.parse(r.meta);
			} catch {
				/* a bad row reads the default */
			}
		}
		return resolveLinks(metas);
	} catch {
		return DEFAULT_LINKS;
	}
}

/** The editor's view of one list: its document, or null before anyone saves. */
export async function getLinksDoc(db: D1Database, key: LinkListKey): Promise<Doc | null> {
	const def = linkList(key);
	return def ? getBySlug(db, LINKS_KIND, def.slug) : null;
}

/** The items the editor opens with: the working copy, else the code defaults. */
export function editorItems(key: LinkListKey, doc: Doc | null): LinkItem[] {
	return (doc && readLinkItems(key, doc.meta)) || defaultItems(key);
}

/** Saves the working copy (creates the document on the first save). Does not publish. */
export async function saveLinks(
	db: D1Database,
	key: LinkListKey,
	items: LinkItem[],
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<DocResult> {
	const def = linkList(key);
	if (!def) return { ok: false, problem: 'not-found' satisfies DocProblem };
	let doc = await getBySlug(db, LINKS_KIND, def.slug);
	if (!doc) {
		const made = await createDocument(
			db,
			{ kind: LINKS_KIND, slug: def.slug, title: def.title, meta: { items: defaultItems(key) } },
			by,
			new Date(),
			BUILT_IN_NOTE
		);
		if (!made.ok) return made;
		doc = made.doc;
		expectedUpdatedAt = undefined;
	}
	return saveDraft(db, doc.id, { title: def.title, meta: { items }, note, expectedUpdatedAt }, by);
}

/** Makes the working copy live. */
export async function publishLinks(
	db: D1Database,
	key: LinkListKey,
	by: string,
	note: string
): Promise<DocResult> {
	const doc = await getLinksDoc(db, key);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return publish(db, doc.id, by, note);
}

/** Brings an old version back into the working copy (live only when published). */
export async function restoreLinks(
	db: D1Database,
	key: LinkListKey,
	revisionId: number,
	by: string
): Promise<DocResult> {
	const doc = await getLinksDoc(db, key);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return restore(db, doc.id, revisionId, by);
}

/** Back to the built-in list: hides the document (kept with every version). */
export async function archiveLinks(
	db: D1Database,
	key: LinkListKey,
	by: string
): Promise<DocResult> {
	const doc = await getLinksDoc(db, key);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return archive(db, doc.id, by);
}

/** Bring an archived list back. */
export async function unarchiveLinks(
	db: D1Database,
	key: LinkListKey,
	by: string
): Promise<DocResult> {
	const doc = await getLinksDoc(db, key);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return unarchive(db, doc.id, by);
}
