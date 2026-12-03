// The coordinators' note in D1: the `note`/`current` document (src/lib/coordinator-note.ts has
// the shape). Readers get `liveNote` (the published copy, or null: nothing is drawn); it never
// throws. Saving publishes at once with the person's words on what changed, which makes a new
// version; "Take it down" archives (nothing is deleted, and a later save brings it back).
//
// These helpers do not check who is asking: routes call requireCan(locals, 'news.edit').
import { NOTE_KIND, NOTE_SLUG, type LiveNote } from '#lib/coordinator-note.js';
import {
	archive,
	createDocument,
	getBySlug,
	publish,
	saveDraft,
	unarchive,
	type Doc,
	type DocResult
} from './documents.js';

/** What home shows: the live note, or null. Never throws. */
export async function liveNote(db: D1Database): Promise<LiveNote | null> {
	try {
		const d = await getBySlug(db, NOTE_KIND, NOTE_SLUG);
		if (!d || d.status !== 'published' || !d.published) return null;
		const title = typeof d.published.title === 'string' ? d.published.title.trim() : '';
		const body = typeof d.published.body === 'string' ? d.published.body.trim() : '';
		if (!title || !body) return null;
		return { title, body, version: d.published.at };
	} catch {
		return null;
	}
}

/** The editor's view: the document or null if nobody has written one yet. */
export const getNoteDoc = (db: D1Database): Promise<Doc | null> =>
	getBySlug(db, NOTE_KIND, NOTE_SLUG);

/** Save and publish at once. Creates the document on the first save; wakes an archived one. */
export async function saveNote(
	db: D1Database,
	input: { title: string; body: string },
	changed: string,
	by: string,
	expectedUpdatedAt?: string,
	now = new Date()
): Promise<DocResult> {
	let doc = await getBySlug(db, NOTE_KIND, NOTE_SLUG);
	if (!doc) {
		const made = await createDocument(
			db,
			{ kind: NOTE_KIND, slug: NOTE_SLUG, title: input.title, body: input.body },
			by,
			now
		);
		if (!made.ok) return made;
		doc = made.doc;
		expectedUpdatedAt = undefined;
	} else if (doc.status === 'archived') {
		const woke = await unarchive(db, doc.id, by, now);
		if (!woke.ok) return woke;
		expectedUpdatedAt = undefined;
	}
	const saved = await saveDraft(
		db,
		doc.id,
		{ title: input.title, body: input.body, note: changed, expectedUpdatedAt },
		by,
		now
	);
	if (!saved.ok) return saved;
	return publish(db, saved.doc.id, by, changed, now);
}

/** Take the live note down. The document and its history stay. */
export async function takeNoteDown(db: D1Database, by: string): Promise<DocResult> {
	const doc = await getBySlug(db, NOTE_KIND, NOTE_SLUG);
	if (!doc) return { ok: false, problem: 'not-found' };
	return archive(db, doc.id, by);
}
