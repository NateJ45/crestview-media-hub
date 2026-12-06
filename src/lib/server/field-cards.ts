// The field cards in D1: one document per job, kind `field-card`, slug `photo` or `video`
// (src/lib/field-cards.ts has the shape, the checks and the built-in words). Readers get
// `getFieldCard`, the published card over the code default; it never throws and never returns
// an empty card. Editing has a draft and Publish like the other kinds; lines are archived inside
// the card, never deleted.
//
// Ticks (`field_card_ticks`, migration 0141): a person's before and after ticks for one shoot
// they hold a live claim on, in that claim's job. The person is always passed in from
// `locals.rota` by the route. Untick archives; nothing is deleted. Never shown to anyone else.
//
// The document helpers do not check who is asking: routes call requireCan(locals, ...).
import {
	FIELD_CARD_KIND,
	FIELD_CARD_TITLES,
	defaultFieldCard,
	readFieldCard,
	tickIds,
	type FieldCard,
	type FieldCardJob
} from '#lib/field-cards.js';
import { cleanSituations, type SituationKey } from '#lib/shot-list.js';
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
	type DocProblem,
	type DocResult
} from './documents.js';

const metaOf = (card: FieldCard) => {
	const { job: _job, ...rest } = card;
	return rest;
};

/** What readers get: the published card over the built-in one. Never throws. */
export async function getFieldCard(db: D1Database, job: FieldCardJob): Promise<FieldCard> {
	try {
		const row = await db
			.prepare(
				`SELECT published_meta AS meta FROM documents
				 WHERE kind = ? AND slug = ? AND status = 'published'`
			)
			.bind(FIELD_CARD_KIND, job)
			.first<{ meta: string | null }>();
		if (!row?.meta) return defaultFieldCard(job);
		return readFieldCard(job, JSON.parse(row.meta)) ?? defaultFieldCard(job);
	} catch {
		return defaultFieldCard(job);
	}
}

/** The editor's document, or null before anyone saves. */
export function getFieldCardDoc(db: D1Database, job: FieldCardJob): Promise<Doc | null> {
	return getBySlug(db, FIELD_CARD_KIND, job);
}

/** The card the editor opens with: the working copy, else the built-in one. */
export function fieldCardEditorCard(job: FieldCardJob, doc: Doc | null): FieldCard {
	return (doc && readFieldCard(job, doc.meta)) || defaultFieldCard(job);
}

/** Saves the working copy (creates the document on the first save). Does not publish. */
export async function saveFieldCard(
	db: D1Database,
	card: FieldCard,
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<DocResult> {
	let doc = await getFieldCardDoc(db, card.job);
	if (!doc) {
		const made = await createDocument(
			db,
			{
				kind: FIELD_CARD_KIND,
				slug: card.job,
				title: FIELD_CARD_TITLES[card.job],
				meta: metaOf(defaultFieldCard(card.job))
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
		{ title: FIELD_CARD_TITLES[card.job], meta: metaOf(card), note, expectedUpdatedAt },
		by
	);
}

async function withDoc(
	db: D1Database,
	job: FieldCardJob,
	run: (id: string) => Promise<DocResult>
): Promise<DocResult> {
	const doc = await getFieldCardDoc(db, job);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return run(doc.id);
}

/** Makes the working copy live. */
export const publishFieldCard = (db: D1Database, job: FieldCardJob, by: string, note: string) =>
	withDoc(db, job, (id) => publish(db, id, by, note));

/** Brings an old version back into the working copy (live only when published). */
export const restoreFieldCard = (
	db: D1Database,
	job: FieldCardJob,
	revisionId: number,
	by: string
) => withDoc(db, job, (id) => restore(db, id, revisionId, by));

/** Back to the built-in card: hides the document (kept with every version). */
export const archiveFieldCard = (db: D1Database, job: FieldCardJob, by: string) =>
	withDoc(db, job, (id) => archive(db, id, by));

/** Brings an archived card back. */
export const unarchiveFieldCard = (db: D1Database, job: FieldCardJob, by: string) =>
	withDoc(db, job, (id) => unarchive(db, id, by));

// ---------- ticks ----------

export interface TickShoot {
	id: string;
	title: string;
	date: string;
}

/**
 * The shoot a person may tick on for this job: one they hold a live claim on in that job,
 * not archived. Null otherwise (the card then shows the lists without saving ticks).
 */
export async function tickShoot(
	db: D1Database,
	person: string,
	shootId: string,
	job: FieldCardJob
): Promise<TickShoot | null> {
	if (!person || !shootId) return null;
	const row = await db
		.prepare(
			`SELECT s.id, s.title, s.date FROM shoots s
			 JOIN shoot_claims c ON c.shoot_id = s.id
			 WHERE s.id = ? AND c.person = ? AND c.job = ? AND c.archived_at IS NULL
			   AND s.status != 'archived'`
		)
		.bind(shootId, person, job)
		.first<TickShoot>();
	return row ?? null;
}

/** The item ids this person has ticked for the shoot and job. */
export async function myTicks(
	db: D1Database,
	person: string,
	shootId: string,
	job: FieldCardJob
): Promise<string[]> {
	const r = await db
		.prepare(
			`SELECT item FROM field_card_ticks
			 WHERE person = ? AND shoot_id = ? AND job = ? AND archived_at IS NULL`
		)
		.bind(person, shootId, job)
		.all<{ item: string }>();
	return r.results.map((x) => x.item);
}

export type TickResult = { ok: true } | { ok: false; problem: 'no-claim' | 'unknown-item' };

export const TICK_WORDS: Record<'no-claim' | 'unknown-item', string> = {
	'no-claim': 'Ticks are kept for a shoot you have claimed. Open the card from your shoot.',
	'unknown-item': 'That line has changed. Reload the card and try again.'
};

/**
 * Ticks or unticks one line. The shoot claim is checked here, not trusted from the page; a
 * second tick of the same line changes nothing (the live index), an untick archives.
 */
export async function setTick(
	db: D1Database,
	person: string,
	shootId: string,
	card: FieldCard,
	item: string,
	on: boolean,
	now = new Date()
): Promise<TickResult> {
	if (!(await tickShoot(db, person, shootId, card.job))) return { ok: false, problem: 'no-claim' };
	if (!tickIds(card).has(item)) return { ok: false, problem: 'unknown-item' };
	const at = now.toISOString();
	if (on)
		await db
			.prepare(
				`INSERT INTO field_card_ticks (id, person, shoot_id, job, item, ticked_at)
				 VALUES (?, ?, ?, ?, ?, ?)
				 ON CONFLICT DO NOTHING`
			)
			.bind(crypto.randomUUID(), person, shootId, card.job, item, at)
			.run();
	else
		await db
			.prepare(
				`UPDATE field_card_ticks SET archived_at = ?
				 WHERE person = ? AND shoot_id = ? AND job = ? AND item = ? AND archived_at IS NULL`
			)
			.bind(at, person, shootId, card.job, item)
			.run();
	return { ok: true };
}

/** The tricky-bit keys a shoot lists, so its card opens those sections first. */
export async function shootSituations(db: D1Database, shootId: string): Promise<SituationKey[]> {
	const r = await db
		.prepare(`SELECT situations FROM shoots WHERE id = ?`)
		.bind(shootId)
		.first<{ situations: string | null }>();
	return cleanSituations(r?.situations ?? '');
}
