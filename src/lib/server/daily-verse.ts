// The daily verses in D1: one document, kind `verses`, slug `daily` (src/lib/daily-verse.ts has
// the fields, the checks, the defaults and the day picker). Readers get `getVerses`, the
// published list over the code default; it never throws and never returns an empty list.
// Editing has a draft and Publish, like the other kinds; verses are archived inside the list,
// never deleted.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'verses.edit').
import {
	DEFAULT_SETTINGS,
	DEFAULT_VERSES,
	VERSES_KIND,
	VERSES_SLUG,
	VERSES_TITLE,
	defaultVerseItems,
	readVerseItems,
	readVerseSettings,
	resolveVerses,
	type Verse,
	type VerseItem,
	type VerseSettings
} from '#lib/daily-verse.js';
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

/** What the home uses: the published verses over the defaults, in order. Never throws. */
export async function getVerses(db: D1Database): Promise<Verse[]> {
	try {
		const row = await db
			.prepare(
				`SELECT published_meta AS meta FROM documents
				 WHERE kind = ? AND slug = ? AND status = 'published'`
			)
			.bind(VERSES_KIND, VERSES_SLUG)
			.first<{ meta: string | null }>();
		if (!row?.meta) return DEFAULT_VERSES;
		return resolveVerses(JSON.parse(row.meta));
	} catch {
		return DEFAULT_VERSES;
	}
}

/** The editor's document, or null before anyone saves. */
export function getVersesDoc(db: D1Database): Promise<Doc | null> {
	return getBySlug(db, VERSES_KIND, VERSES_SLUG);
}

/** The items the editor opens with: the working copy, else the code defaults. */
export function versesEditorItems(doc: Doc | null): VerseItem[] {
	return (doc && readVerseItems(doc.meta)) || defaultVerseItems();
}

/** The translation and credit the editor opens with: the working copy's, else the BSB's. */
export function versesEditorSettings(doc: Doc | null): VerseSettings {
	return doc && readVerseItems(doc.meta) ? readVerseSettings(doc.meta) : DEFAULT_SETTINGS;
}

/** Saves the working copy (creates the document on the first save). Does not publish. */
export async function saveVerses(
	db: D1Database,
	items: VerseItem[],
	settings: VerseSettings,
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<DocResult> {
	let doc = await getVersesDoc(db);
	if (!doc) {
		const made = await createDocument(
			db,
			{
				kind: VERSES_KIND,
				slug: VERSES_SLUG,
				title: VERSES_TITLE,
				meta: { items: defaultVerseItems(), ...DEFAULT_SETTINGS }
			},
			by,
			new Date(),
			BUILT_IN_NOTE
		);
		if (!made.ok) return made;
		doc = made.doc;
		expectedUpdatedAt = undefined;
	}
	return saveDraft(
		db,
		doc.id,
		{ title: VERSES_TITLE, meta: { items, ...settings }, note, expectedUpdatedAt },
		by
	);
}

async function withDoc(
	db: D1Database,
	run: (id: string) => Promise<DocResult>
): Promise<DocResult> {
	const doc = await getVersesDoc(db);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return run(doc.id);
}

/** Makes the working copy live. */
export const publishVerses = (db: D1Database, by: string, note: string) =>
	withDoc(db, (id) => publish(db, id, by, note));

/** Brings an old version back into the working copy (live only when published). */
export const restoreVerses = (db: D1Database, revisionId: number, by: string) =>
	withDoc(db, (id) => restore(db, id, revisionId, by));

/** Back to the built-in list: hides the document (kept with every version). */
export const archiveVerses = (db: D1Database, by: string) =>
	withDoc(db, (id) => archive(db, id, by));

/** Bring an archived list back. */
export const unarchiveVerses = (db: D1Database, by: string) =>
	withDoc(db, (id) => unarchive(db, id, by));
