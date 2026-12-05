// Feedback about the hub (table feedback, migration 0039; docs/REFERENCE.md "Feedback"). App-owned D1
// only: nothing is emailed, nothing leaves the hub, rows are archived and never deleted.
// Routes check the capability; the sender is always the signed-in person.
import {
	DOING_MAX,
	MESSAGE_MAX,
	PER_PERSON_PER_DAY,
	cleanPath,
	isFeedbackKind,
	isFeedbackState,
	type FeedbackKind,
	type FeedbackState
} from '#lib/feedback.js';
import { audit } from './db.js';

export type Outcome =
	{ ok: true; message: string } | { ok: false; status: number; message: string };

const no = (status: number, message: string): Outcome => ({ ok: false, status, message });

export interface FeedbackInput {
	doing?: unknown;
	message?: unknown;
	kind?: unknown;
	path?: unknown;
	sunday?: unknown;
	/** A booth map suggestion: the map, and the box or line on it (or empty). */
	map?: { id: string; part: string };
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export async function sendFeedback(
	db: D1Database,
	who: { person: string; name: string },
	input: FeedbackInput,
	now = new Date()
): Promise<Outcome> {
	if (!who.person || !who.name) return no(403, 'Sign in to send feedback.');
	const message = text(input.message);
	const doing = text(input.doing);
	if (!message) return no(400, 'Say what happened, or what would help.');
	if (message.length > MESSAGE_MAX || doing.length > DOING_MAX)
		return no(400, 'That is a bit long. Please shorten it.');
	if (!isFeedbackKind(input.kind))
		return no(400, 'Pick one: something broke, confusing, or an idea.');
	const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
	// The count and the write are one statement, so a burst cannot slip past the limit.
	const r = await db
		.prepare(
			`INSERT INTO feedback (id, created_at, person, name, doing, message, kind, path, sunday, map_id, map_part)
			 SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?12, ?13
			 WHERE (SELECT COUNT(*) FROM feedback WHERE person = ?3 AND created_at > ?10) < ?11`
		)
		.bind(
			crypto.randomUUID(),
			now.toISOString(),
			who.person,
			who.name,
			doing,
			message,
			input.kind,
			cleanPath(input.path),
			input.sunday === true ? 1 : 0,
			dayAgo,
			PER_PERSON_PER_DAY,
			input.map?.id ?? '',
			input.map?.part ?? ''
		)
		.run();
	if (!(r.meta?.changes ?? 0))
		return no(429, 'You have sent a lot today. Please try again tomorrow.');
	return { ok: true, message: 'Thank you. The leaders will see it in the hub.' };
}

export interface Feedback {
	id: string;
	createdAt: string;
	name: string;
	doing: string;
	message: string;
	kind: FeedbackKind;
	path: string;
	sunday: boolean;
	state: FeedbackState;
	stateBy: string | null;
	archived: boolean;
}

interface Row {
	id: string;
	created_at: string;
	name: string;
	doing: string;
	message: string;
	kind: FeedbackKind;
	path: string;
	sunday: number;
	state: FeedbackState;
	state_by: string | null;
	archived_at: string | null;
}

/** Newest first, for the triage list (feedback.triage). */
export async function listFeedback(db: D1Database, limit = 200): Promise<Feedback[]> {
	const { results } = await db
		.prepare(
			`SELECT id, created_at, name, doing, message, kind, path, sunday, state, state_by, archived_at
			 FROM feedback ORDER BY created_at DESC, id LIMIT ?`
		)
		.bind(limit)
		.all<Row>();
	return results.map((r) => ({
		id: r.id,
		createdAt: r.created_at,
		name: r.name,
		doing: r.doing,
		message: r.message,
		kind: r.kind,
		path: r.path,
		sunday: !!r.sunday,
		state: r.state,
		stateBy: r.state_by,
		archived: !!r.archived_at
	}));
}

/** Open suggestions for one booth map (Feedback items that name it), newest first. First names only. */
export async function mapSuggestions(
	db: D1Database,
	mapId: string
): Promise<{ id: string; at: string; who: string; message: string; part: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT id, created_at, name, message, map_part FROM feedback
			 WHERE map_id = ? AND state != 'done' AND archived_at IS NULL
			 ORDER BY created_at DESC, id LIMIT 50`
		)
		.bind(mapId)
		.all<{ id: string; created_at: string; name: string; message: string; map_part: string }>();
	return results.map((r) => ({
		id: r.id,
		at: r.created_at,
		who: (r.name ?? '').trim().split(/\s+/)[0] ?? '',
		message: r.message,
		part: r.map_part
	}));
}

/** Marks a map suggestion Done, only when it really is about that map. A suggestion never changes the map. */
export async function doneMapSuggestion(
	db: D1Database,
	mapId: string,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE feedback SET state = 'done', state_at = ?, state_by = ? WHERE id = ? AND map_id = ?`
		)
		.bind(now.toISOString(), by, id, mapId)
		.run();
	if (!(r.meta?.changes ?? 0)) return false;
	await audit(db, by, 'feedbackState', { id, state: 'done', map: mapId });
	return true;
}

export async function countNewFeedback(db: D1Database): Promise<number> {
	const r = await db
		.prepare(`SELECT COUNT(*) AS n FROM feedback WHERE state = 'new' AND archived_at IS NULL`)
		.first<{ n: number }>();
	return r?.n ?? 0;
}

export async function setFeedbackState(
	db: D1Database,
	id: string,
	state: unknown,
	by: string,
	now = new Date()
): Promise<Outcome> {
	if (!isFeedbackState(state)) return no(400, 'That is not a state feedback can be in.');
	const r = await db
		.prepare(`UPDATE feedback SET state = ?, state_at = ?, state_by = ? WHERE id = ?`)
		.bind(state, now.toISOString(), by, id)
		.run();
	if (!(r.meta?.changes ?? 0)) return no(404, 'That feedback is not there.');
	await audit(db, by, 'feedbackState', { id, state });
	return { ok: true, message: 'Saved.' };
}

/** Put it away, or bring it back. Never deleted. */
export async function setFeedbackArchived(
	db: D1Database,
	id: string,
	archived: boolean,
	by: string,
	now = new Date()
): Promise<Outcome> {
	const r = await db
		.prepare(`UPDATE feedback SET archived_at = ?, archived_by = ? WHERE id = ?`)
		.bind(archived ? now.toISOString() : null, archived ? by : null, id)
		.run();
	if (!(r.meta?.changes ?? 0)) return no(404, 'That feedback is not there.');
	await audit(db, by, archived ? 'feedbackArchive' : 'feedbackRestore', { id });
	return { ok: true, message: archived ? 'Archived.' : 'Back in the list.' };
}
