// "Try a Sunday" enquiries: the public sign-up form writes them, /admin reads them.
// App-owned D1 table (migrations/0004_enquiries.sql, 0005 adds the email columns). Nothing
// here sends email and nothing is written to the Sheet: enquiry-notify.ts asks the Sheet's
// script to email the coordinators, and records here whether that worked.

import { audit } from './db.js';

export const ENQUIRY_JOBS = ['any', 'sound', 'pp', 'stream', 'cam', 'photo', 'video'] as const;
export type EnquiryJob = (typeof ENQUIRY_JOBS)[number];
export const ENQUIRY_STATUSES = ['new', 'contacted', 'closed'] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

/**
 * Where an enquiry has got to on the board (migration 0025). `closed` is "Not going ahead":
 * kept, never deleted. Each stage also counts as one of the older statuses.
 */
export const ENQUIRY_STAGES = ['new', 'contacted', 'tried', 'joined', 'closed'] as const;
export type EnquiryStage = (typeof ENQUIRY_STAGES)[number];
export const STAGE_STATUS: Record<EnquiryStage, EnquiryStatus> = {
	new: 'new',
	contacted: 'contacted',
	tried: 'contacted',
	joined: 'contacted',
	closed: 'closed'
};
export const isEnquiryStage = (v: unknown): v is EnquiryStage =>
	typeof v === 'string' && (ENQUIRY_STAGES as readonly string[]).includes(v);

/** What the form and /admin call each choice. */
export const ENQUIRY_JOB_WORDS: Record<EnquiryJob, string> = {
	any: 'Not sure yet',
	sound: 'Sound',
	pp: 'ProPresenter',
	stream: 'Stream',
	cam: 'Camera',
	photo: 'Photos',
	video: 'Video'
};

/** Did the email to the coordinators go? null = never tried (fixture mode, or an older row). */
export const ENQUIRY_NOTIFY = ['sent', 'failed'] as const;
export type EnquiryNotify = (typeof ENQUIRY_NOTIFY)[number];

export interface Enquiry {
	id: number;
	createdAt: string;
	name: string;
	contact: string;
	job: EnquiryJob;
	status: EnquiryStatus;
	stage: EnquiryStage;
	stageChangedAt: string | null;
	stageChangedBy: string | null;
	handledBy: string | null;
	handledAt: string | null;
	notify: EnquiryNotify | null;
	notifyAt: string | null;
}

export interface EnquiryInput {
	name: string;
	contact: string;
	job: string;
}

export type EnquiryErrors = Partial<Record<'name' | 'contact' | 'job', string>>;

/** One sender may post this many times an hour; the whole form this many times a day. */
export const PER_SENDER_PER_HOUR = 3;
export const PER_DAY = 40;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Is `contact` an email address or a phone number (seven or more digits)? */
export function contactKind(contact: string): 'email' | 'phone' | null {
	const c = contact.trim();
	if (EMAIL.test(c)) return 'email';
	if (/^[\d\s().+-]+$/.test(c) && c.replace(/\D/g, '').length >= 7) return 'phone';
	return null;
}

/** Trim and check the three fields. Errors are in the words the form shows. */
export function validateEnquiry(
	input: EnquiryInput
):
	| { ok: true; value: { name: string; contact: string; job: EnquiryJob } }
	| { ok: false; errors: EnquiryErrors } {
	const name = input.name.replace(/\s+/g, ' ').trim();
	const contact = input.contact.trim();
	const errors: EnquiryErrors = {};
	if (name.length < 2) errors.name = 'Please tell us your name.';
	else if (name.length > 80) errors.name = 'That name is too long. A first name is fine.';
	if (!contact) errors.contact = 'Please add an email address or a phone number.';
	else if (contact.length > 120 || !contactKind(contact))
		errors.contact = 'That does not look like an email address or a phone number.';
	const job = (ENQUIRY_JOBS as readonly string[]).includes(input.job)
		? (input.job as EnquiryJob)
		: null;
	if (!job) errors.job = 'Please pick a job, or "Not sure yet".';
	if (Object.keys(errors).length || !job) return { ok: false, errors };
	return { ok: true, value: { name, contact, job } };
}

/** A salted hash of the sender's address: enough to rate limit, not enough to identify. */
export async function hashSender(ip: string, salt: string): Promise<string> {
	const bytes = await crypto.subtle.digest(
		'SHA-256',
		new TextEncoder().encode(`enquiry:${salt}:${ip}`)
	);
	return [...new Uint8Array(bytes).slice(0, 12)]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

export type AddResult = 'saved' | 'duplicate' | 'limited';

/** A row that was just stored: what the email to the coordinators needs. */
export interface SavedEnquiry {
	id: number;
	createdAt: string;
	name: string;
	contact: string;
	job: EnquiryJob;
}

/** As saveEnquiry, for callers that only need to know what happened. */
export async function addEnquiry(
	db: D1Database,
	value: { name: string; contact: string; job: EnquiryJob },
	ipHash: string,
	now = new Date()
): Promise<AddResult> {
	return (await saveEnquiry(db, value, ipHash, now)).result;
}

/**
 * Save an enquiry. The same contact asking again within a day is not stored twice
 * ('duplicate': the form still says thank you). Over the limits nothing is stored ('limited').
 * `saved` is set only when a new row went in, so only a real new enquiry can lead to an email.
 */
export async function saveEnquiry(
	db: D1Database,
	value: { name: string; contact: string; job: EnquiryJob },
	ipHash: string,
	now = new Date()
): Promise<{ result: AddResult; saved?: SavedEnquiry }> {
	const hourAgo = new Date(now.getTime() - 3_600_000).toISOString();
	const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
	const counts = await db
		.prepare(
			`SELECT
				(SELECT COUNT(*) FROM enquiries WHERE ip_hash = ?1 AND created_at > ?2) AS sender,
				(SELECT COUNT(*) FROM enquiries WHERE created_at > ?3) AS day,
				(SELECT COUNT(*) FROM enquiries WHERE lower(contact) = lower(?4) AND created_at > ?3) AS same`
		)
		.bind(ipHash, hourAgo, dayAgo, value.contact)
		.first<{ sender: number; day: number; same: number }>();
	if (counts && counts.same > 0) return { result: 'duplicate' };
	if (counts && (counts.sender >= PER_SENDER_PER_HOUR || counts.day >= PER_DAY))
		return { result: 'limited' };
	const createdAt = now.toISOString();
	const row = await db
		.prepare(
			`INSERT INTO enquiries (created_at, name, contact, job, ip_hash) VALUES (?, ?, ?, ?, ?) RETURNING id`
		)
		.bind(createdAt, value.name, value.contact, value.job, ipHash)
		.first<{ id: number }>();
	if (!row) return { result: 'saved' };
	return { result: 'saved', saved: { id: row.id, createdAt, ...value } };
}

/** Record whether the email to the coordinators went. */
export async function setEnquiryNotify(
	db: D1Database,
	id: number,
	notify: EnquiryNotify,
	now = new Date()
): Promise<void> {
	await db
		.prepare(`UPDATE enquiries SET notify = ?, notify_at = ? WHERE id = ?`)
		.bind(notify, now.toISOString(), id)
		.run();
}

interface Row {
	id: number;
	created_at: string;
	name: string;
	contact: string;
	job: string;
	status: string;
	stage: string;
	stage_changed_at: string | null;
	stage_changed_by: string | null;
	handled_by: string | null;
	handled_at: string | null;
	notify: string | null;
	notify_at: string | null;
}

const toEnquiry = (r: Row): Enquiry => ({
	id: r.id,
	createdAt: r.created_at,
	name: r.name,
	contact: r.contact,
	job: r.job as EnquiryJob,
	status: r.status as EnquiryStatus,
	stage: isEnquiryStage(r.stage) ? r.stage : 'new',
	stageChangedAt: r.stage_changed_at,
	stageChangedBy: r.stage_changed_by,
	handledBy: r.handled_by,
	handledAt: r.handled_at,
	notify: (ENQUIRY_NOTIFY as readonly string[]).includes(r.notify ?? '')
		? (r.notify as EnquiryNotify)
		: null,
	notifyAt: r.notify_at
});

/** Newest first. For coordinator pages only: these are real people's contact details. */
export async function listEnquiries(
	db: D1Database,
	opts: { status?: EnquiryStatus; limit?: number } = {}
): Promise<Enquiry[]> {
	const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
	const cols = `id, created_at, name, contact, job, status, stage, stage_changed_at, stage_changed_by, handled_by, handled_at, notify, notify_at`;
	const stmt = opts.status
		? db
				.prepare(
					`SELECT ${cols} FROM enquiries WHERE status = ? ORDER BY created_at DESC, id DESC LIMIT ?`
				)
				.bind(opts.status, limit)
		: db
				.prepare(`SELECT ${cols} FROM enquiries ORDER BY created_at DESC, id DESC LIMIT ?`)
				.bind(limit);
	const { results } = await stmt.all<Row>();
	return results.map(toEnquiry);
}

export async function countNewEnquiries(db: D1Database): Promise<number> {
	const row = await db
		.prepare(`SELECT COUNT(*) AS n FROM enquiries WHERE status = 'new'`)
		.first<{ n: number }>();
	return row?.n ?? 0;
}

/** Mark an enquiry new, contacted or closed. `who` is the coordinator's rota name. */
export async function setEnquiryStatus(
	db: D1Database,
	id: number,
	status: EnquiryStatus,
	who: string,
	now = new Date()
): Promise<boolean> {
	if (!(ENQUIRY_STATUSES as readonly string[]).includes(status)) return false;
	const handled = status === 'new' ? null : who;
	const at = status === 'new' ? null : now.toISOString();
	const found = await db.prepare(`SELECT id FROM enquiries WHERE id = ?`).bind(id).first();
	if (!found) return false;
	await db
		.prepare(
			`UPDATE enquiries SET status = ?1, handled_by = ?2, handled_at = ?3,
				stage = CASE WHEN ?1 = 'contacted' AND stage NOT IN ('new', 'closed') THEN stage ELSE ?1 END
			 WHERE id = ?4`
		)
		.bind(status, handled, at, id)
		.run();
	return true;
}

/**
 * Move an enquiry to any stage (the board). Writes the stage and who and when, and keeps the
 * older status in step. Nothing is emailed and nothing is deleted. False if it is not there.
 */
export async function setEnquiryStage(
	db: D1Database,
	id: number,
	stage: EnquiryStage,
	who: string,
	now = new Date()
): Promise<boolean> {
	if (!isEnquiryStage(stage)) return false;
	const status = STAGE_STATUS[stage];
	const at = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE enquiries SET stage = ?1, status = ?2, stage_changed_at = ?3, stage_changed_by = ?4,
				handled_by = CASE WHEN ?2 = 'new' THEN NULL ELSE ?4 END,
				handled_at = CASE WHEN ?2 = 'new' THEN NULL ELSE ?3 END
			 WHERE id = ?5`
		)
		.bind(stage, status, at, who, id)
		.run();
	return (r.meta?.changes ?? 0) > 0;
}

export type MoveOutcome = { ok: true } | { ok: false; status: 400 | 404; message: string };

/**
 * The board's write: checks the stage strictly (one of the five, nothing else), moves the
 * enquiry and records it in the audit log (the id and the stage only, never contact details).
 */
export async function moveEnquiry(
	db: D1Database,
	input: { id: unknown; stage: unknown },
	who: string,
	now = new Date()
): Promise<MoveOutcome> {
	const id = Number(input.id);
	if (!Number.isInteger(id) || id <= 0)
		return { ok: false, status: 400, message: 'No enquiry given.' };
	if (!isEnquiryStage(input.stage))
		return { ok: false, status: 400, message: 'That is not a stage an enquiry can be in.' };
	const moved = await setEnquiryStage(db, id, input.stage, who, now);
	if (!moved) return { ok: false, status: 404, message: 'That enquiry is not there any more.' };
	await audit(db, who, 'enquiryStage', { id, stage: input.stage });
	return { ok: true };
}
