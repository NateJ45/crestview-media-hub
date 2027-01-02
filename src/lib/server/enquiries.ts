// "Try a Sunday" enquiries: the public sign-up form writes them, /admin reads them.
// App-owned D1 table (migrations/0004_enquiries.sql, 0005 adds the email columns). Nothing
// here sends email and nothing is written to the Sheet: enquiry-notify.ts asks the Sheet's
// script to email the coordinators, and records here whether that worked.

import { liveJobNames } from '#lib/job-names.js';
import { isBareEmail } from '#lib/contact-link.js';
import { LEADER_TEAMS, type LeaderTeam } from '#lib/capabilities.js';
import { byDesk } from '#lib/team-pick.js';
import { audit } from './db.js';
import { enquiryLine } from './chat-lines.js';
import { BAND_JOBS, BAND_JOB_WORDS, isBandJob } from '#lib/band-jobs.js';

export const ENQUIRY_JOBS = [
	'any',
	'sound',
	'pp',
	'stream',
	'cam',
	'photo',
	'video',
	...BAND_JOBS
] as const;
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
export const ENQUIRY_JOB_WORDS: Record<EnquiryJob, string> = liveJobNames(
	{
		any: 'Not sure yet',
		sound: 'Sound',
		pp: 'ProPresenter',
		stream: 'Stream',
		cam: 'Camera',
		photo: 'Photo',
		video: 'Video',
		...BAND_JOB_WORDS
	},
	// The form's plural, while the job keeps its built-in name.
	{ photo: 'Photos' }
);

/** Did the email to the coordinators go? null = never tried (fixture mode, or an older row). */
export const ENQUIRY_NOTIFY = ['sent', 'failed'] as const;
export type EnquiryNotify = (typeof ENQUIRY_NOTIFY)[number];

export interface Enquiry {
	id: number;
	createdAt: string;
	name: string;
	contact: string;
	job: EnquiryJob;
	/** Every job they ticked, in form order; `job` is the first (migration 0137). */
	jobs: EnquiryJob[];
	status: EnquiryStatus;
	stage: EnquiryStage;
	stageChangedAt: string | null;
	stageChangedBy: string | null;
	handledBy: string | null;
	handledAt: string | null;
	notify: EnquiryNotify | null;
	/** The Sunday they would like to shadow (yyyy-mm-dd), or null for any. Migration 0111. */
	sunday: string | null;
	notifyAt: string | null;
	/** What they wanted to ask, as typed (optional, migration 0136). Coordinators only. */
	question: string | null;
}

export interface EnquiryInput {
	name: string;
	contact: string;
	job: string;
	/** Every ticked job (the form's checkboxes); when given, `job` is ignored. */
	jobs?: string[];
	/** From a shadow-a-Sunday link: kept only if it is a Sunday from yesterday to 120 days ahead. */
	sunday?: string;
	/** "Anything you'd like to ask?": optional, up to QUESTION_MAX characters. */
	question?: string;
}

/** The longest question the form takes. */
export const QUESTION_MAX = 500;

/** How far ahead a picked Sunday may be. */
export const SUNDAY_AHEAD_DAYS = 120;

/** A picked Sunday, or null: a real Sunday (yyyy-mm-dd) not long past and not too far ahead. */
export function pickSunday(v: unknown, now = new Date()): string | null {
	if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
	const d = new Date(`${v}T12:00:00Z`);
	if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v || d.getUTCDay() !== 0)
		return null;
	const days = (d.getTime() - now.getTime()) / 86_400_000;
	return days >= -1 && days <= SUNDAY_AHEAD_DAYS ? v : null;
}

/** "Sunday, December 13" for a picked Sunday. */
export function sundayWords(iso: string): string {
	return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/** "Sound", "Sound and Camera", "Sound, Camera and Photos". */
export function jobListWords(jobs: readonly string[]): string {
	const w = jobs.map((j) => ENQUIRY_JOB_WORDS[j as EnquiryJob] ?? j);
	return w.length < 2 ? (w[0] ?? '') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`;
}

/** Ticked jobs, cleaned: known keys only, each once, in form order; "Not sure yet" only alone. */
export function pickJobs(input: readonly unknown[]): EnquiryJob[] {
	const set = new Set(input.filter((j): j is string => typeof j === 'string'));
	const jobs = ENQUIRY_JOBS.filter((j) => set.has(j));
	return jobs.length > 1 ? jobs.filter((j) => j !== 'any') : jobs;
}

/** Stored as a comma list (migration 0137); an older row has only `job`. */
function readJobs(stored: string | null, job: string): EnquiryJob[] {
	const jobs = stored ? pickJobs(stored.split(',')) : [];
	return jobs.length ? jobs : [job as EnquiryJob];
}

/**
 * Which Leaders desks an enquiry belongs to (decision 12, docs/CREATIVE-SPLIT-PLAN.md): by the jobs
 * picked, Photo and Video to Creative, the four booth jobs to AV, "Not sure yet" to both.
 */
export function enquiryTeams(e: { job: string; jobs?: readonly string[] }): LeaderTeam[] {
	const jobs = e.jobs?.length ? e.jobs : [e.job];
	const creative = jobs.some((j) => j === 'photo' || j === 'video' || j === 'any');
	// A band job is the worship leaders' (enquiryIsBand), never an AV one: a band-only sign-up is
	// on no Leaders desk's board.
	const av = jobs.some((j) => j !== 'photo' && j !== 'video' && !isBandJob(j));
	return LEADER_TEAMS.filter((t) => byDesk(t, { av, creative }));
}

/** Did this enquiry pick a band job (step 6 of the worship band rota)? It then goes to the worship leads. */
export function enquiryIsBand(e: { job: string; jobs?: readonly string[] }): boolean {
	return (e.jobs?.length ? e.jobs : [e.job]).some(isBandJob);
}

/** Only the band sign-ups, for the worship leaders' board. */
export function bandEnquiries<T extends { job: string; jobs?: readonly string[] }>(list: T[]): T[] {
	return list.filter(enquiryIsBand);
}

/** The jobs in words, with the Sunday they picked: "Sound and Camera, to shadow Sunday, December 13". */
export function enquiryJobLine(e: {
	job: EnquiryJob | string;
	jobs?: readonly string[];
	sunday?: string | null;
}): string {
	const words = jobListWords(e.jobs?.length ? e.jobs : [e.job]);
	return e.sunday ? `${words}, to shadow ${sundayWords(e.sunday)}` : words;
}

/** The parts of it a reply's first line says. "Not sure yet" is no job to thank somebody for. */
export const askedParts = (e: {
	job: EnquiryJob | string;
	jobs?: readonly string[];
	sunday?: string | null;
}) => ({
	jobs: e.job === 'any' ? '' : jobListWords(e.jobs?.length ? e.jobs : [e.job]),
	sunday: e.sunday ? sundayWords(e.sunday) : ''
});

/** The form's job keys as the Training tab's (`TRAINING_JOBS`); band jobs and "Not sure yet" have none. */
const TRAINING_OF: Partial<Record<EnquiryJob, string>> = {
	sound: 'sound',
	pp: 'pro',
	stream: 'stream',
	cam: 'camera',
	photo: 'photo',
	video: 'video'
};

/** The first ticked job the hub trains for, as a training key ("camera"), or null. */
export function enquiryTrainingJob(e: { job: string; jobs?: readonly string[] }): string | null {
	const jobs = e.jobs?.length ? e.jobs : [e.job];
	for (const j of jobs) {
		const t = TRAINING_OF[j as EnquiryJob];
		if (t) return t;
	}
	return null;
}

/**
 * What "Add <name> to the Roster" fills in from an enquiry (package 6 of docs/flow-audit/PLAN.md):
 * the name, the address when the contact is an email (never a phone: the Roster's phone stays
 * out of the hub), the jobs in words and as keys, and whether they asked for Photo or Video (the
 * Creative schedule box starts ticked). For a page that checked `enquiries.read`.
 */
export interface EnquiryPrefill {
	id: string;
	name: string;
	email: string;
	jobs: string;
	/** The AV jobs among them, as the hub's own job keys: "What can they do?" starts at Learning. */
	jobKeys: string[];
	creative: boolean;
}

export function enquiryPrefill(e: Enquiry): EnquiryPrefill {
	const jobs = e.jobs?.length ? e.jobs : [e.job];
	return {
		id: String(e.id),
		name: e.name.trim(),
		email: contactKind(e.contact) === 'email' ? e.contact.trim() : '',
		jobs: jobListWords(jobs),
		jobKeys: jobs.flatMap((j) => {
			const key = j === 'photo' || j === 'video' ? undefined : TRAINING_OF[j as EnquiryJob];
			return key ? [key] : [];
		}),
		creative: jobs.some((j) => j === 'photo' || j === 'video')
	};
}

export type EnquiryErrors = Partial<Record<'name' | 'contact' | 'job' | 'question', string>>;

/** One sender may post this many times an hour; the whole form this many times a day. */
export const PER_SENDER_PER_HOUR = 3;
export const PER_DAY = 40;

/** Is `contact` a bare email address (isBareEmail) or a phone number (seven or more digits)? */
export function contactKind(contact: string): 'email' | 'phone' | null {
	const c = contact.trim();
	if (isBareEmail(c)) return 'email';
	if (/^[\d\s().+-]+$/.test(c) && c.replace(/\D/g, '').length >= 7) return 'phone';
	return null;
}

/** Trim and check the three fields. Errors are in the words the form shows. */
export function validateEnquiry(
	input: EnquiryInput,
	now = new Date()
):
	| {
			ok: true;
			value: {
				name: string;
				contact: string;
				job: EnquiryJob;
				jobs: EnquiryJob[];
				sunday: string | null;
				question: string | null;
			};
	  }
	| { ok: false; errors: EnquiryErrors } {
	const name = input.name.replace(/\s+/g, ' ').trim();
	const contact = input.contact.trim();
	const errors: EnquiryErrors = {};
	if (name.length < 2) errors.name = 'Please tell us your name.';
	else if (name.length > 80) errors.name = 'That name is too long. A first name is fine.';
	if (!contact) errors.contact = 'Please add an email address or a phone number.';
	else if (contact.length > 120 || !contactKind(contact))
		errors.contact = 'That does not look like an email address or a phone number.';
	const jobs = pickJobs(input.jobs ?? [input.job]);
	const job = jobs[0] ?? null;
	if (!job) errors.job = 'Please pick at least one job, or "Not sure yet".';
	// Line breaks kept, other runs of spaces folded; empty means no question.
	const question = (input.question ?? '')
		.replace(/\r\n?/g, '\n')
		.replace(/[^\S\n]+/g, ' ')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	if (question.length > QUESTION_MAX)
		errors.question = `Please keep it under ${QUESTION_MAX} characters. A leader can answer the rest in person.`;
	if (Object.keys(errors).length || !job) return { ok: false, errors };
	return {
		ok: true,
		value: {
			name,
			contact,
			job,
			jobs,
			sunday: pickSunday(input.sunday, now),
			question: question || null
		}
	};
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
	jobs: EnquiryJob[];
	sunday: string | null;
	question: string | null;
}

/** As saveEnquiry, for callers that only need to know what happened. */
export async function addEnquiry(
	db: D1Database,
	value: {
		name: string;
		contact: string;
		job: EnquiryJob;
		jobs?: EnquiryJob[];
		sunday?: string | null;
		question?: string | null;
	},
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
	value: {
		name: string;
		contact: string;
		job: EnquiryJob;
		jobs?: EnquiryJob[];
		sunday?: string | null;
		question?: string | null;
	},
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
			`INSERT INTO enquiries (created_at, name, contact, job, jobs, ip_hash, sunday, question) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
		)
		.bind(
			createdAt,
			value.name,
			value.contact,
			value.job,
			(value.jobs?.length ? value.jobs : [value.job]).join(','),
			ipHash,
			value.sunday ?? null,
			value.question ?? null
		)
		.first<{ id: number }>();
	if (!row) return { result: 'saved' };
	await enquiryLine(db, { id: row.id, job: value.job }, now);
	return {
		result: 'saved',
		saved: {
			id: row.id,
			createdAt,
			...value,
			jobs: value.jobs?.length ? value.jobs : [value.job],
			sunday: value.sunday ?? null,
			question: value.question ?? null
		}
	};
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
	jobs: string | null;
	status: string;
	stage: string;
	stage_changed_at: string | null;
	stage_changed_by: string | null;
	handled_by: string | null;
	handled_at: string | null;
	notify: string | null;
	notify_at: string | null;
	sunday: string | null;
	question: string | null;
}

const toEnquiry = (r: Row): Enquiry => ({
	id: r.id,
	createdAt: r.created_at,
	name: r.name,
	contact: r.contact,
	job: r.job as EnquiryJob,
	jobs: readJobs(r.jobs, r.job),
	status: r.status as EnquiryStatus,
	stage: isEnquiryStage(r.stage) ? r.stage : 'new',
	stageChangedAt: r.stage_changed_at,
	stageChangedBy: r.stage_changed_by,
	handledBy: r.handled_by,
	handledAt: r.handled_at,
	notify: (ENQUIRY_NOTIFY as readonly string[]).includes(r.notify ?? '')
		? (r.notify as EnquiryNotify)
		: null,
	notifyAt: r.notify_at,
	sunday: r.sunday ?? null,
	question: r.question ?? null
});

/** Newest first. For coordinator pages only: these are real people's contact details. */
export async function listEnquiries(
	db: D1Database,
	opts: { status?: EnquiryStatus; limit?: number } = {}
): Promise<Enquiry[]> {
	const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
	const cols = `id, created_at, name, contact, job, jobs, status, stage, stage_changed_at, stage_changed_by, handled_by, handled_at, notify, notify_at, sunday, question`;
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

/**
 * The unanswered ones every Needs you works from. One size for both desks and the rail's count,
 * so a page that asks for all three reads them once (timing.ts shares identical reads).
 */
export const newEnquiries = (db: D1Database) => listEnquiries(db, { status: 'new', limit: 50 });

/** One enquiry, or null. For leader pages only (real contact details). */
export async function getEnquiry(db: D1Database, id: number): Promise<Enquiry | null> {
	const cols = `id, created_at, name, contact, job, jobs, status, stage, stage_changed_at, stage_changed_by, handled_by, handled_at, notify, notify_at, sunday, question`;
	const row = await db.prepare(`SELECT ${cols} FROM enquiries WHERE id = ?`).bind(id).first<Row>();
	return row ? toEnquiry(row) : null;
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
	// Somebody further along stays there; else who moved them and when is kept, as on the page.
	const stays = `?1 = 'contacted' AND stage NOT IN ('new', 'closed')`;
	await db
		.prepare(
			`UPDATE enquiries SET status = ?1, handled_by = ?2, handled_at = ?3,
				stage_changed_by = CASE WHEN ${stays} THEN stage_changed_by ELSE ?5 END,
				stage_changed_at = CASE WHEN ${stays} THEN stage_changed_at ELSE ?6 END,
				stage = CASE WHEN ${stays} THEN stage ELSE ?1 END
			 WHERE id = ?4`
		)
		.bind(status, handled, at, id, who, now.toISOString())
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
		return { ok: false, status: 400, message: 'No sign-up given.' };
	if (!isEnquiryStage(input.stage))
		return { ok: false, status: 400, message: 'That is not a place a sign-up can be in.' };
	const moved = await setEnquiryStage(db, id, input.stage, who, now);
	if (!moved) return { ok: false, status: 404, message: 'That sign-up is not there any more.' };
	await audit(db, who, 'enquiryStage', { id, stage: input.stage });
	return { ok: true };
}
