// Shoot templates in D1: one document, kind `shoot-template`, slug `shoot-templates`
// (src/lib/shoot-templates.ts has the fields, the checks and the built-in defaults). The Post a
// shoot form reads `readShootTemplates`: the PUBLISHED list over the defaults, never the working
// copy; it never throws. Editing has a draft and Publish like the other kinds; the whole list can
// be hidden (archived), which brings back the built-in ones. Nothing is deleted.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'shoots.manage').
import {
	SHOOT_TEMPLATE_KIND,
	SHOOT_TEMPLATE_SLUG,
	SHOOT_TEMPLATE_TITLE,
	defaultShootTemplates,
	readTemplateItems,
	resolveTemplates,
	type ShootTemplate,
	type ShootTemplateItem
} from '#lib/shoot-templates.js';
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

/** The form's list: the published templates, else the built-in ones. Never throws. */
export async function readShootTemplates(db: D1Database): Promise<ShootTemplate[]> {
	try {
		const row = await db
			.prepare(
				`SELECT published_meta AS meta FROM documents
				 WHERE kind = ? AND slug = ? AND status = 'published'`
			)
			.bind(SHOOT_TEMPLATE_KIND, SHOOT_TEMPLATE_SLUG)
			.first<{ meta: string | null }>();
		return resolveTemplates(row?.meta ? JSON.parse(row.meta) : undefined);
	} catch {
		return resolveTemplates(undefined);
	}
}

/** The editor's document, or null before anyone saves. */
export function getShootTemplateDoc(db: D1Database): Promise<Doc | null> {
	return getBySlug(db, SHOOT_TEMPLATE_KIND, SHOOT_TEMPLATE_SLUG);
}

/** The items the editor opens with: the working copy, else the built-in list. */
export function shootTemplateEditorItems(doc: Doc | null): ShootTemplateItem[] {
	return (doc && readTemplateItems(doc.meta)) || defaultShootTemplates();
}

/** Saves the working copy (creates the document on the first save). Does not publish. */
export async function saveShootTemplates(
	db: D1Database,
	items: ShootTemplateItem[],
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<DocResult> {
	let doc = await getShootTemplateDoc(db);
	if (!doc) {
		const made = await createDocument(
			db,
			{
				kind: SHOOT_TEMPLATE_KIND,
				slug: SHOOT_TEMPLATE_SLUG,
				title: SHOOT_TEMPLATE_TITLE,
				meta: { items: defaultShootTemplates() }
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
		{ title: SHOOT_TEMPLATE_TITLE, meta: { items }, note, expectedUpdatedAt },
		by
	);
}

async function withDoc(
	db: D1Database,
	run: (id: string) => Promise<DocResult>
): Promise<DocResult> {
	const doc = await getShootTemplateDoc(db);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return run(doc.id);
}

/** Makes the working copy live. */
export const publishShootTemplates = (db: D1Database, by: string, note: string) =>
	withDoc(db, (id) => publish(db, id, by, note));

/** Brings an old version back into the working copy (live only when published). */
export const restoreShootTemplates = (db: D1Database, revisionId: number, by: string) =>
	withDoc(db, (id) => restore(db, id, revisionId, by));

/** Hides the edited list (the built-in templates show again); kept with every version. */
export const archiveShootTemplates = (db: D1Database, by: string) =>
	withDoc(db, (id) => archive(db, id, by));

/** Bring an archived list back. */
export const unarchiveShootTemplates = (db: D1Database, by: string) =>
	withDoc(db, (id) => unarchive(db, id, by));
