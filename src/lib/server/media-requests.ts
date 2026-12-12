// Media requests (D1: media_requests, media_request_files; migration 0148; pictures in R2 under
// requests/<request_id>/<file_id>). Church staff, leaders and team members ask the Media Team
// for work (`requests.send`); leaders run it on a board (`requests.manage`). App-owned: nothing
// goes to the Sheet and nobody is emailed. Archive, never delete. Audit rows hold ids only.
//
// The requester is ALWAYS the signed-in person (`personKey(locals)`), never a form field. An
// AV request makes a draft event through the Events rota's own `saveEvent`, and a photo request
// makes a shoot through the shoot board's own `createShoot`: this file never fills a slot or
// a claim. Each link is stored once, by a guarded UPDATE where the column is still empty.
import { audit } from './db.js';
import { createShoot, setShootStatus } from './shoots.js';
import { saveEvent, setEventStatus } from './events.js';
import { sniffMedia } from './media.js';
import { stripLocation } from './strip-location.js';
import {
	FILE_BYTES,
	LIMITS,
	MAX_FILES,
	REQUEST_STAGES,
	cleanRequestInput,
	canMakeEvent,
	canMakeShoot,
	KIND_WORDS,
	firstName,
	type MediaRequest,
	type RequestFile,
	type RequestKind,
	type RequestProblem,
	type RequestStage
} from '#lib/media-requests.js';

interface Row {
	id: string;
	kind: string;
	title: string;
	details: string;
	due: string | null;
	event_date: string | null;
	event_time: string | null;
	room: string;
	requester_key: string;
	requester_name: string;
	stage: string;
	assignee: string | null;
	answer: string;
	event_id: string | null;
	shoot_id: string | null;
	stage_changed_by: string | null;
	stage_changed_at: string | null;
	created_at: string;
	updated_at: string;
	archived_at: string | null;
}
interface FileRow {
	id: string;
	request_id: string;
	name: string;
	mime: string;
	bytes: number;
}

const toRequest = (r: Row, files: RequestFile[]): MediaRequest => ({
	id: r.id,
	kind: r.kind as RequestKind,
	title: r.title,
	details: r.details,
	due: r.due,
	eventDate: r.event_date,
	eventTime: r.event_time,
	room: r.room,
	requesterKey: r.requester_key,
	requesterName: r.requester_name,
	stage: r.stage as RequestStage,
	assignee: r.assignee,
	answer: r.answer,
	eventId: r.event_id,
	shootId: r.shoot_id,
	stageChangedBy: r.stage_changed_by,
	stageChangedAt: r.stage_changed_at,
	createdAt: r.created_at,
	updatedAt: r.updated_at,
	archivedAt: r.archived_at,
	files
});

async function withFiles(db: D1Database, rows: Row[]): Promise<MediaRequest[]> {
	if (!rows.length) return [];
	const marks = rows.map(() => '?').join(',');
	const { results } = await db
		.prepare(
			`SELECT id, request_id, name, mime, bytes FROM media_request_files
			 WHERE request_id IN (${marks}) ORDER BY created_at`
		)
		.bind(...rows.map((r) => r.id))
		.all<FileRow>();
	const by = new Map<string, RequestFile[]>();
	for (const f of results) {
		const list = by.get(f.request_id) ?? [];
		list.push({ id: f.id, name: f.name, mime: f.mime, bytes: f.bytes });
		by.set(f.request_id, list);
	}
	return rows.map((r) => toRequest(r, by.get(r.id) ?? []));
}

/** Every live request, newest first (the leaders' board). Archived ones only when asked. */
export async function listRequests(
	db: D1Database,
	opts: { includeArchived?: boolean } = {}
): Promise<MediaRequest[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM media_requests ${opts.includeArchived ? '' : 'WHERE archived_at IS NULL'}
			 ORDER BY created_at DESC LIMIT 300`
		)
		.all<Row>();
	return withFiles(db, results);
}

/** A person's own live requests, newest first. */
export async function listMine(db: D1Database, key: string): Promise<MediaRequest[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM media_requests WHERE requester_key = ? AND archived_at IS NULL
			 ORDER BY created_at DESC LIMIT 100`
		)
		.bind(key)
		.all<Row>();
	return withFiles(db, results);
}

/** Live requests a leader gave to this person (their rota name), newest given first. */
export async function listGivenTo(db: D1Database, rota: string): Promise<MediaRequest[]> {
	if (!rota) return [];
	const { results } = await db
		.prepare(
			`SELECT * FROM media_requests WHERE assignee = ? AND archived_at IS NULL
			 ORDER BY COALESCE(assigned_at, created_at) DESC LIMIT 100`
		)
		.bind(rota)
		.all<Row>();
	return withFiles(db, results);
}

/** Requests given to this person since `since` and not finished yet: For you items (hub only). */
export async function givenFor(
	db: D1Database,
	rota: string,
	since: string
): Promise<{ id: string; title: string; at: string }[]> {
	if (!rota) return [];
	const { results } = await db
		.prepare(
			`SELECT id, title, assigned_at AS at FROM media_requests
			 WHERE assignee = ? AND assigned_at >= ? AND archived_at IS NULL
			   AND stage NOT IN ('delivered', 'declined')
			 ORDER BY assigned_at DESC LIMIT 10`
		)
		.bind(rota, since)
		.all<{ id: string; title: string; at: string }>();
	return results;
}

export async function getRequest(db: D1Database, id: string): Promise<MediaRequest | null> {
	const r = await db.prepare(`SELECT * FROM media_requests WHERE id = ?`).bind(id).first<Row>();
	return r ? (await withFiles(db, [r]))[0] : null;
}

// ---------- asking ----------

export type SendOutcome =
	| { ok: true; request: MediaRequest }
	| { ok: false; problem: RequestProblem | 'files' | 'file-big' | 'file-type' | 'file-many' };

export const SEND_WORDS: Record<Exclude<SendOutcome, { ok: true }>['problem'], string> = {
	kind: 'Pick what kind of help you need.',
	title: 'Give the request a short title.',
	'title-long': `Keep the title under ${LIMITS.title} characters.`,
	'details-long': `Keep the details under ${LIMITS.details} characters.`,
	due: 'Pick a day it is needed by, or leave it empty.',
	'event-date': 'Pick the day of the event, or leave it empty.',
	'event-needed': 'Photos and AV are for an event: add its day.',
	'event-time': 'Write the time like 18:30, or leave it empty.',
	'room-long': `Keep the room under ${LIMITS.room} characters.`,
	files: 'That picture could not be read.',
	'file-big': `Pictures can be up to ${Math.round(FILE_BYTES / 1_000_000)} MB each.`,
	'file-type': 'Pictures only for now: JPEG, PNG or WebP.',
	'file-many': `You can attach up to ${MAX_FILES} pictures.`
};

export interface Attachment {
	name: string;
	bytes: Uint8Array;
}

/**
 * Send a request. `who.key` and `who.name` are the signed-in person (`personKey`, and their
 * name: only the first name is kept). Pictures are checked first, then stored with their
 * location removed; if any picture is refused nothing is saved.
 */
export async function sendRequest(
	db: D1Database,
	bucket: R2Bucket,
	raw: Record<string, unknown>,
	files: Attachment[],
	who: { key: string; name: string },
	now = new Date()
): Promise<SendOutcome> {
	const c = cleanRequestInput(raw);
	if (!c.ok) return c;
	if (files.length > MAX_FILES) return { ok: false, problem: 'file-many' };
	const checked: { name: string; mime: string; bytes: Uint8Array }[] = [];
	for (const f of files) {
		if (f.bytes.length === 0) return { ok: false, problem: 'files' };
		if (f.bytes.length > FILE_BYTES) return { ok: false, problem: 'file-big' };
		const mime = sniffMedia(f.bytes);
		if (!mime || mime === 'video/mp4') return { ok: false, problem: 'file-type' };
		checked.push({
			name: f.name.replace(/[^\w.\- ]+/g, '').slice(0, 80) || 'picture',
			mime,
			bytes: stripLocation(mime, f.bytes).bytes
		});
	}
	const i = c.input;
	const id = crypto.randomUUID();
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO media_requests (id, kind, title, details, due, event_date, event_time, room,
			 requester_key, requester_name, stage, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)`
		)
		.bind(
			id,
			i.kind,
			i.title,
			i.details,
			i.due,
			i.eventDate,
			i.eventTime,
			i.room,
			who.key,
			firstName(who.name) || 'Someone',
			at,
			at
		)
		.run();
	for (const f of checked) {
		const fid = crypto.randomUUID();
		await bucket.put(`requests/${id}/${fid}`, stripLocation(f.mime, f.bytes).bytes, {
			httpMetadata: { contentType: f.mime }
		});
		await db
			.prepare(
				`INSERT INTO media_request_files (id, request_id, name, mime, bytes, created_at)
				 VALUES (?, ?, ?, ?, ?, ?)`
			)
			.bind(fid, id, f.name, f.mime, f.bytes.length, at)
			.run();
	}
	await audit(db, who.key, 'request.send', { id, kind: i.kind, files: checked.length });
	return { ok: true, request: (await getRequest(db, id))! };
}

/** A picture's bytes for the person allowed to see it (the route checks who). */
export async function requestFile(
	db: D1Database,
	bucket: R2Bucket,
	fileId: string
): Promise<{
	file: RequestFile;
	requestId: string;
	requesterKey: string;
	/** Who has it (a rota name), so they can open the brief's pictures too. */
	assignee: string | null;
	body: ReadableStream;
} | null> {
	const f = await db
		.prepare(
			`SELECT f.id, f.request_id, f.name, f.mime, f.bytes, r.requester_key AS rk, r.assignee AS who
			 FROM media_request_files f JOIN media_requests r ON r.id = f.request_id WHERE f.id = ?`
		)
		.bind(fileId)
		.first<FileRow & { rk: string; who: string | null }>();
	if (!f) return null;
	const obj = await bucket.get(`requests/${f.request_id}/${f.id}`);
	if (!obj) return null;
	return {
		file: { id: f.id, name: f.name, mime: f.mime, bytes: f.bytes },
		requestId: f.request_id,
		requesterKey: f.rk,
		assignee: f.who,
		body: obj.body
	};
}

/** Take back your own request while no leader has looked at it (still New): archives it. */
export async function withdrawRequest(
	db: D1Database,
	id: string,
	key: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE media_requests SET archived_at = ?1, updated_at = ?1
			 WHERE id = ?2 AND requester_key = ?3 AND stage = 'new' AND archived_at IS NULL`
		)
		.bind(now.toISOString(), id, key)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, key, 'request.withdraw', { id });
	return true;
}

// ---------- leaders (requests.manage) ----------

export type MoveOutcome = { ok: true } | { ok: false; message: string };

/** Any stage to any other. One guarded write naming the stage it leaves, so a stale board cannot
 *  silently undo a colleague's move. `answer` is the note the requester reads (kept when empty). */
export async function moveRequest(
	db: D1Database,
	id: string,
	to: string,
	by: string,
	opts: { from?: string; answer?: string } = {},
	now = new Date()
): Promise<MoveOutcome> {
	if (!REQUEST_STAGES.includes(to as RequestStage))
		return { ok: false, message: 'Pick a stage from the list.' };
	const answer = (opts.answer ?? '').replace(/\r\n/g, '\n').trim();
	if (answer.length > LIMITS.answer)
		return { ok: false, message: `Keep the note under ${LIMITS.answer} characters.` };
	const at = now.toISOString();
	const cur = await db
		.prepare(`SELECT stage FROM media_requests WHERE id = ? AND archived_at IS NULL`)
		.bind(id)
		.first<{ stage: string }>();
	if (!cur) return { ok: false, message: 'That request is not on the board any more.' };
	if (opts.from && cur.stage !== opts.from)
		return { ok: false, message: 'Someone just moved that one. The board is up to date now.' };
	if (cur.stage === to && !answer) return { ok: true };
	const r = await db
		.prepare(
			`UPDATE media_requests SET stage = ?1, answer = CASE WHEN ?2 = '' THEN answer ELSE ?2 END,
			 stage_changed_by = ?3, stage_changed_at = ?4, updated_at = ?4
			 WHERE id = ?5 AND stage = ?6 AND archived_at IS NULL`
		)
		.bind(to, answer, by, at, id, cur.stage)
		.run();
	if (!r.meta.changes)
		return { ok: false, message: 'Someone just moved that one. The board is up to date now.' };
	await audit(db, by, 'request.move', { id, from: cur.stage, to });
	return { ok: true };
}

/** Put a team member (a Roster name from `candidates`) on a request, or take them off with ''. */
export async function assignRequest(
	db: D1Database,
	id: string,
	person: string,
	candidates: readonly string[],
	by: string,
	now = new Date()
): Promise<MoveOutcome> {
	const who = person.trim();
	if (who && !candidates.includes(who))
		return { ok: false, message: 'Pick someone from the list.' };
	// assigned_at moves only when the person changes ("Given to me" and its For you item), so a
	// Save that leaves them alone does not tell them again.
	const r = await db
		.prepare(
			`UPDATE media_requests SET
			   assigned_at = CASE WHEN ?1 IS NULL THEN NULL WHEN assignee IS ?1 THEN assigned_at ELSE ?2 END,
			   assignee = ?1, updated_at = ?2
			 WHERE id = ?3 AND archived_at IS NULL`
		)
		.bind(who || null, now.toISOString(), id)
		.run();
	if (!r.meta.changes) return { ok: false, message: 'That request is not on the board any more.' };
	await audit(db, by, 'request.assign', { id, set: !!who });
	return { ok: true };
}

export async function archiveRequest(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE media_requests SET archived_at = ?1, updated_at = ?1 WHERE id = ?2 AND archived_at IS NULL`
		)
		.bind(now.toISOString(), id)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, 'request.archive', { id });
	return true;
}

export type MakeOutcome = { ok: true; id: string } | { ok: false; message: string };

/**
 * An accepted AV-for-an-event request becomes a DRAFT event on the Events rota (team AV, no
 * crew yet: the leader adds roles there, so no crew logic is repeated here). Linked once; a
 * draft that loses a race is archived, not left behind.
 */
export async function makeDraftEvent(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<MakeOutcome> {
	const r = await getRequest(db, id);
	if (!r || r.archivedAt)
		return { ok: false, message: 'That request is not on the board any more.' };
	if (!canMakeEvent(r))
		return { ok: false, message: 'Only an AV request with an event day makes a draft event.' };
	const made = await saveEvent(
		db,
		null,
		{
			team: 'av',
			title: r.title,
			date: r.eventDate!,
			start: r.eventTime ?? '09:00',
			endTime: null,
			place: r.room,
			notes:
				`From a media request (${KIND_WORDS[r.kind]}).${r.details ? `\n\n${r.details}` : ''}`.slice(
					0,
					2000
				),
			roles: [],
			draft: true
		},
		by,
		now
	);
	if (!made.ok)
		return { ok: false, message: 'The event could not be drafted. Open Events and add it there.' };
	const eventId = made.event.id;
	const u = await db
		.prepare(
			`UPDATE media_requests SET event_id = ?1, updated_at = ?2 WHERE id = ?3 AND event_id IS NULL AND archived_at IS NULL`
		)
		.bind(eventId, now.toISOString(), id)
		.run();
	if (!u.meta.changes) {
		await setEventStatus(db, eventId, 'archived', by, now);
		return { ok: false, message: 'Someone just made the draft event for this one.' };
	}
	await audit(db, by, 'request.event', { id, event: eventId });
	return { ok: true, id: eventId };
}

/** A photo request becomes a shoot through the shoot board's own `createShoot`. Linked once. */
export async function makeShoot(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<MakeOutcome> {
	const r = await getRequest(db, id);
	if (!r || r.archivedAt)
		return { ok: false, message: 'That request is not on the board any more.' };
	if (!canMakeShoot(r))
		return { ok: false, message: 'Only a photo request with an event day makes a shoot.' };
	const made = await createShoot(
		db,
		{
			date: r.eventDate,
			start: r.eventTime ?? '09:00',
			title: r.title,
			place: r.room,
			kind: 'photo',
			needs: '1',
			brief: r.details
		},
		by,
		now
	);
	if (!made.ok)
		return { ok: false, message: 'The shoot could not be made. Post it on the shoot board.' };
	const u = await db
		.prepare(
			`UPDATE media_requests SET shoot_id = ?1, updated_at = ?2 WHERE id = ?3 AND shoot_id IS NULL AND archived_at IS NULL`
		)
		.bind(made.shoot.id, now.toISOString(), id)
		.run();
	if (!u.meta.changes) {
		await setShootStatus(db, made.shoot.id, 'archived', by, now);
		return { ok: false, message: 'Someone just made the shoot for this one.' };
	}
	await audit(db, by, 'request.shoot', { id, shoot: made.shoot.id });
	return { ok: true, id: made.shoot.id };
}

// ---------- the queue and For you ----------

/** New requests nobody has looked at: the "Needs you" row (requests.manage only). */
export async function newRequestsForQueue(
	db: D1Database
): Promise<{ id: string; title: string; kind: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT id, title, kind FROM media_requests WHERE stage = 'new' AND archived_at IS NULL
			 ORDER BY created_at LIMIT 20`
		)
		.all<{ id: string; title: string; kind: string }>();
	return results;
}

/** The person's own requests delivered since `since`: For you items (hub only, no push). */
export async function deliveredFor(
	db: D1Database,
	key: string,
	since: string
): Promise<{ id: string; title: string; at: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT id, title, stage_changed_at AS at FROM media_requests
			 WHERE requester_key = ? AND stage = 'delivered' AND archived_at IS NULL
			   AND stage_changed_at >= ? ORDER BY stage_changed_at DESC LIMIT 10`
		)
		.bind(key, since)
		.all<{ id: string; title: string; at: string }>();
	return results;
}
