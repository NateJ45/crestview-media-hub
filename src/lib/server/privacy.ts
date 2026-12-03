// The privacy page in D1: the `privacy`/`hub` document (src/lib/privacy.ts has the shape and the
// code default). The public page and its links exist only while a person has published it:
// `livePrivacy` and `privacyIsLive` return nothing for no document, a draft, an archived one,
// or a copy whose history has no publish by a person (written by Import or straight into the
// database, the same "untouched counts as absent" rule as the public pages). Both never throw:
// D1 being down means no page and no links, never the code default.
//
// These helpers do not check who is asking: routes call requireCan (pages.edit to write,
// privacy.publish to publish or take down).
import { DEFAULT_PRIVACY, PRIVACY_KIND, PRIVACY_SLUG, type PrivacyWords } from '#lib/privacy.js';
import {
	BUILT_IN_NOTE,
	archive,
	createDocument,
	getBySlug,
	publish,
	restore,
	saveDraft,
	unarchive,
	type Doc,
	type DocResult
} from './documents.js';

/** Who a copy no person made is credited to (as in public-pages.ts). */
const IMPORT_BY = 'Import';

// Published, live words present, and a person (not Import) has published it at least once.
const LIVE_SQL = `SELECT d.published_title AS title, d.published_body AS body, d.published_at AS at
	FROM documents d
	WHERE d.kind = ? AND d.slug = ? AND d.status = 'published' AND d.published_at IS NOT NULL
	AND EXISTS (SELECT 1 FROM document_revisions r
		WHERE r.document_id = d.id AND r.action = 'publish' AND r.edited_by <> ?)`;

/** The published words visitors read, or null: then /privacy is a 404. Never throws. */
export async function livePrivacy(
	db: D1Database
): Promise<(PrivacyWords & { updatedAt: string }) | null> {
	try {
		const r = await db
			.prepare(LIVE_SQL)
			.bind(PRIVACY_KIND, PRIVACY_SLUG, IMPORT_BY)
			.first<{ title: string | null; body: string | null; at: string }>();
		const title = r?.title?.trim() ?? '';
		const body = r?.body?.trim() ?? '';
		if (!r || !title || !body) return null;
		return { title, body, updatedAt: r.at };
	} catch {
		return null;
	}
}

/** Whether the footer and sign-in links show. Never throws. */
export async function privacyIsLive(db: D1Database): Promise<boolean> {
	return (await livePrivacy(db)) !== null;
}

/** The editor's view: the document, or null before anyone has saved. */
export const getPrivacyDoc = (db: D1Database): Promise<Doc | null> =>
	getBySlug(db, PRIVACY_KIND, PRIVACY_SLUG);

/** The words the form opens with: the working copy, else the code default. */
export function privacyOfDoc(doc: Doc | null): PrivacyWords {
	return doc ? { title: doc.title, body: doc.body } : { ...DEFAULT_PRIVACY };
}

/**
 * Saves the working copy (never live by itself), creating the document on the first save with
 * the built-in words as its first version.
 */
export async function savePrivacy(
	db: D1Database,
	words: PrivacyWords,
	note: string,
	by: string,
	expectedUpdatedAt?: string,
	now = new Date()
): Promise<DocResult> {
	let doc = await getPrivacyDoc(db);
	if (!doc) {
		const made = await createDocument(
			db,
			{ kind: PRIVACY_KIND, slug: PRIVACY_SLUG, ...DEFAULT_PRIVACY },
			by,
			now,
			BUILT_IN_NOTE
		);
		if (!made.ok) return made;
		doc = made.doc;
		expectedUpdatedAt = undefined;
	}
	return saveDraft(db, doc.id, { ...words, note, expectedUpdatedAt }, by, now);
}

async function withDoc(db: D1Database, fn: (doc: Doc) => Promise<DocResult>): Promise<DocResult> {
	const doc = await getPrivacyDoc(db);
	return doc ? fn(doc) : { ok: false, problem: 'not-found' };
}

/** Make the saved working copy the public page. */
export const publishPrivacy = (db: D1Database, by: string, note = '') =>
	withDoc(db, (d) => publish(db, d.id, by, note));

/** Copy an older version into the working copy (public only once published). */
export const restorePrivacy = (db: D1Database, revisionId: number, by: string) =>
	withDoc(db, (d) => restore(db, d.id, revisionId, by));

/** Take the page down: /privacy is a 404 and the links go. The words and history stay. */
export const takePrivacyDown = (db: D1Database, by: string) =>
	withDoc(db, (d) => archive(db, d.id, by));

/** Bring a taken-down page back as it was (live again only if it had been published). */
export const bringPrivacyBack = (db: D1Database, by: string) =>
	withDoc(db, (d) => unarchive(db, d.id, by));
