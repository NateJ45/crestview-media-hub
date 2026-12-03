// The under-18 consent sentences in D1: the `minor-words`/`consent` document, meta only (one
// field per switch). Readers get `getConsentSentences`: the published words over the draft
// defaults, never throwing. Saving publishes at once with the person's note (the settings
// pattern, no draft); every save and restore keeps a revision.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'minors.manage').
import {
	CONSENT_SENTENCES_KIND,
	CONSENT_SENTENCES_SLUG,
	CONSENT_SENTENCE_DEFAULTS,
	mergeConsentSentences,
	type ConsentSentences
} from '#lib/minor-words.js';
import {
	createDocument,
	getBySlug,
	getPublished,
	publish,
	restore,
	saveDraft,
	type Doc,
	type DocResult
} from './documents.js';

const TITLE = 'Under-18 consent words';

/** The live words over the draft defaults. Never throws. */
export async function getConsentSentences(db: D1Database): Promise<ConsentSentences> {
	try {
		const live = await getPublished(db, CONSENT_SENTENCES_KIND, CONSENT_SENTENCES_SLUG);
		return mergeConsentSentences(live?.meta);
	} catch {
		return CONSENT_SENTENCE_DEFAULTS;
	}
}

export const getConsentSentencesDoc = (db: D1Database): Promise<Doc | null> =>
	getBySlug(db, CONSENT_SENTENCES_KIND, CONSENT_SENTENCES_SLUG);

/** Save and publish at once; creates the document on the first save. */
export async function saveConsentSentences(
	db: D1Database,
	sentences: ConsentSentences,
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<DocResult> {
	let doc = await getConsentSentencesDoc(db);
	if (!doc) {
		const made = await createDocument(
			db,
			{
				kind: CONSENT_SENTENCES_KIND,
				slug: CONSENT_SENTENCES_SLUG,
				title: TITLE,
				meta: { ...CONSENT_SENTENCE_DEFAULTS }
			},
			by
		);
		if (!made.ok) return made;
		doc = made.doc;
		expectedUpdatedAt = undefined;
	}
	const saved = await saveDraft(
		db,
		doc.id,
		{ title: TITLE, meta: { ...sentences }, note, expectedUpdatedAt },
		by
	);
	if (!saved.ok) return saved;
	return publish(db, saved.doc.id, by, note);
}

/** Brings an old version back and makes it live at once. */
export async function restoreConsentSentences(
	db: D1Database,
	revisionId: number,
	by: string
): Promise<DocResult> {
	const doc = await getConsentSentencesDoc(db);
	if (!doc) return { ok: false, problem: 'not-found' };
	const r = await restore(db, doc.id, revisionId, by);
	if (!r.ok) return r;
	return publish(db, r.doc.id, by, 'Brought back an older version');
}
