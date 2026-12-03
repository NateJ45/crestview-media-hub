// Church staff in D1: one document, kind `staff`, slug `church-staff` (src/lib/church-staff.ts
// has the fields and the checks). The team directory reads `readStaff`: the PUBLISHED list
// only, never the working copy; it never throws and returns [] when nothing is published.
// Editing has a draft and Publish, like the other kinds; people are archived inside the list,
// never deleted.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'staff.edit'), and
// the directory load calls requireCan(locals, 'team.directory').
import {
	STAFF_KIND,
	STAFF_SLUG,
	STAFF_TITLE,
	defaultStaffItems,
	readStaffItems,
	resolveStaff,
	type StaffItem,
	type StaffMember
} from '#lib/church-staff.js';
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

/** The directory's list: the published staff, or []. Never throws. */
export async function readStaff(db: D1Database): Promise<StaffMember[]> {
	try {
		const row = await db
			.prepare(
				`SELECT published_meta AS meta FROM documents
				 WHERE kind = ? AND slug = ? AND status = 'published'`
			)
			.bind(STAFF_KIND, STAFF_SLUG)
			.first<{ meta: string | null }>();
		if (!row?.meta) return [];
		return resolveStaff(JSON.parse(row.meta));
	} catch {
		return [];
	}
}

/** The editor's document, or null before anyone saves. */
export function getStaffDoc(db: D1Database): Promise<Doc | null> {
	return getBySlug(db, STAFF_KIND, STAFF_SLUG);
}

/** The items the editor opens with: the working copy, else the (empty) default. */
export function staffEditorItems(doc: Doc | null): StaffItem[] {
	return (doc && readStaffItems(doc.meta)) || defaultStaffItems();
}

/** Saves the working copy (creates the document on the first save). Does not publish. */
export async function saveStaff(
	db: D1Database,
	items: StaffItem[],
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<DocResult> {
	let doc = await getStaffDoc(db);
	if (!doc) {
		const made = await createDocument(
			db,
			{
				kind: STAFF_KIND,
				slug: STAFF_SLUG,
				title: STAFF_TITLE,
				meta: { items: defaultStaffItems() }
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
		{ title: STAFF_TITLE, meta: { items }, note, expectedUpdatedAt },
		by
	);
}

async function withDoc(
	db: D1Database,
	run: (id: string) => Promise<DocResult>
): Promise<DocResult> {
	const doc = await getStaffDoc(db);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return run(doc.id);
}

/** Makes the working copy live. */
export const publishStaff = (db: D1Database, by: string, note: string) =>
	withDoc(db, (id) => publish(db, id, by, note));

/** Brings an old version back into the working copy (live only when published). */
export const restoreStaff = (db: D1Database, revisionId: number, by: string) =>
	withDoc(db, (id) => restore(db, id, revisionId, by));

/** Hides the whole list from the directory (kept with every version). */
export const archiveStaff = (db: D1Database, by: string) =>
	withDoc(db, (id) => archive(db, id, by));

/** Bring an archived list back. */
export const unarchiveStaff = (db: D1Database, by: string) =>
	withDoc(db, (id) => unarchive(db, id, by));
