// Social desk lists in D1: documents of kind `social-list`, one per list (src/lib/social-lists.ts
// has the lists, the fields and the checks). Readers get `getSocialLists`, the published
// lists over the code defaults; it never throws and never returns an empty list. Editing has a
// draft and Publish, like the other kinds; items are archived inside the list, never deleted.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'social.manage').
import {
	DEFAULT_SOCIAL_LISTS,
	SOCIAL_LIST_KIND,
	ALL_SOCIAL_LISTS,
	defaultItems,
	socialList,
	readSocialItems,
	readSocialLists,
	type SocialItem,
	type SocialListKey,
	type SocialLists
} from '#lib/social-lists.js';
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

/** What the screens use: the published lists over the defaults, read in one query. Never throws. */
export async function getSocialLists(db: D1Database): Promise<SocialLists> {
	try {
		const { results } = await db
			.prepare(
				`SELECT slug, published_meta AS meta FROM documents WHERE kind = ? AND status = 'published'`
			)
			.bind(SOCIAL_LIST_KIND)
			.all<{ slug: string; meta: string | null }>();
		const metas: Partial<Record<SocialListKey, unknown>> = {};
		for (const r of results) {
			const def = ALL_SOCIAL_LISTS.find((l) => l.slug === r.slug);
			if (!def || !r.meta) continue;
			try {
				metas[def.key] = JSON.parse(r.meta);
			} catch {
				/* a bad row reads the default */
			}
		}
		return readSocialLists(metas);
	} catch {
		return DEFAULT_SOCIAL_LISTS;
	}
}

/** The editor's view of one list: its document, or null before anyone saves. */
export async function getSocialDoc(db: D1Database, key: SocialListKey): Promise<Doc | null> {
	const def = socialList(key);
	return def ? getBySlug(db, SOCIAL_LIST_KIND, def.slug) : null;
}

/** The items the editor opens with: the working copy, else the code defaults. */
export function editorItems(key: SocialListKey, doc: Doc | null): SocialItem[] {
	return (doc && readSocialItems(key, doc.meta)) || defaultItems(key);
}

/** Saves the working copy (creates the document on the first save). Does not publish. */
export async function saveSocialList(
	db: D1Database,
	key: SocialListKey,
	items: SocialItem[],
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<DocResult> {
	const def = socialList(key);
	if (!def) return { ok: false, problem: 'not-found' satisfies DocProblem };
	let doc = await getBySlug(db, SOCIAL_LIST_KIND, def.slug);
	if (!doc) {
		const made = await createDocument(
			db,
			{
				kind: SOCIAL_LIST_KIND,
				slug: def.slug,
				title: def.title,
				meta: { items: defaultItems(key) }
			},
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
export async function publishSocialList(
	db: D1Database,
	key: SocialListKey,
	by: string,
	note: string
): Promise<DocResult> {
	const doc = await getSocialDoc(db, key);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return publish(db, doc.id, by, note);
}

/** Brings an old version back into the working copy (live only when published). */
export async function restoreSocialList(
	db: D1Database,
	key: SocialListKey,
	revisionId: number,
	by: string
): Promise<DocResult> {
	const doc = await getSocialDoc(db, key);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return restore(db, doc.id, revisionId, by);
}

/** Back to the built-in list: hides the document (kept with every version). */
export async function archiveSocialList(
	db: D1Database,
	key: SocialListKey,
	by: string
): Promise<DocResult> {
	const doc = await getSocialDoc(db, key);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return archive(db, doc.id, by);
}

/** Bring an archived list back. */
export async function unarchiveSocialList(
	db: D1Database,
	key: SocialListKey,
	by: string
): Promise<DocResult> {
	const doc = await getSocialDoc(db, key);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return unarchive(db, doc.id, by);
}
