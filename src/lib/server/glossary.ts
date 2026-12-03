// Glossary terms in D1: one document, kind `glossary`, slug `terms` (src/lib/glossary.ts has
// the fields, the checks, the defaults and the matcher). Readers get `getGlossary`, the
// published list over the code default; it never throws and never returns an empty list.
// Editing has a draft and Publish, like the other kinds; terms are archived inside the list,
// never deleted.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'glossary.edit').
import {
	DEFAULT_TERMS,
	GLOSSARY_KIND,
	GLOSSARY_SLUG,
	GLOSSARY_TITLE,
	defaultTermItems,
	readTermItems,
	resolveTerms,
	type GlossaryTerm,
	type TermItem
} from '#lib/glossary.js';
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

/** What the screens use: the published terms over the defaults, A to Z. Never throws. */
export async function getGlossary(db: D1Database): Promise<GlossaryTerm[]> {
	try {
		const row = await db
			.prepare(
				`SELECT published_meta AS meta FROM documents
				 WHERE kind = ? AND slug = ? AND status = 'published'`
			)
			.bind(GLOSSARY_KIND, GLOSSARY_SLUG)
			.first<{ meta: string | null }>();
		if (!row?.meta) return DEFAULT_TERMS;
		return resolveTerms(JSON.parse(row.meta));
	} catch {
		return DEFAULT_TERMS;
	}
}

/** The editor's document, or null before anyone saves. */
export function getGlossaryDoc(db: D1Database): Promise<Doc | null> {
	return getBySlug(db, GLOSSARY_KIND, GLOSSARY_SLUG);
}

/** The items the editor opens with: the working copy, else the code defaults. */
export function glossaryEditorItems(doc: Doc | null): TermItem[] {
	return (doc && readTermItems(doc.meta)) || defaultTermItems();
}

/** Saves the working copy (creates the document on the first save). Does not publish. */
export async function saveGlossary(
	db: D1Database,
	items: TermItem[],
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<DocResult> {
	let doc = await getGlossaryDoc(db);
	if (!doc) {
		const made = await createDocument(
			db,
			{
				kind: GLOSSARY_KIND,
				slug: GLOSSARY_SLUG,
				title: GLOSSARY_TITLE,
				meta: { items: defaultTermItems() }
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
		{ title: GLOSSARY_TITLE, meta: { items }, note, expectedUpdatedAt },
		by
	);
}

async function withDoc(
	db: D1Database,
	run: (id: string) => Promise<DocResult>
): Promise<DocResult> {
	const doc = await getGlossaryDoc(db);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return run(doc.id);
}

/** Makes the working copy live. */
export const publishGlossary = (db: D1Database, by: string, note: string) =>
	withDoc(db, (id) => publish(db, id, by, note));

/** Brings an old version back into the working copy (live only when published). */
export const restoreGlossary = (db: D1Database, revisionId: number, by: string) =>
	withDoc(db, (id) => restore(db, id, revisionId, by));

/** Back to the built-in list: hides the document (kept with every version). */
export const archiveGlossary = (db: D1Database, by: string) =>
	withDoc(db, (id) => archive(db, id, by));

/** Bring an archived list back. */
export const unarchiveGlossary = (db: D1Database, by: string) =>
	withDoc(db, (id) => unarchive(db, id, by));
