// Invitations on home, server side (docs/TEAMS-PLAN.md module 8): reads the facts the pure
// rules in src/lib/home/invite.ts decide from, and saves the `invite` documents a coordinator
// edits. Counts, keys and words only: no name of anyone reaches a module. Reads never throw
// (home must draw without them). Saving checks nothing about who: routes call
// requireCan(locals, 'pages.edit').
import type { JobKey } from '#lib/content/hub.js';
import type { InviteFacts } from '#lib/home/types.js';
import { specialOver } from '#lib/service-day.js';
import {
	INVITE_KEYS,
	INVITE_KIND,
	NEWCOMER_QUIET_DAYS,
	OPEN_KEYS,
	OPEN_WEEKS,
	TRAINING_COLUMN,
	inviteMetaOf,
	inviteWords,
	isInviteKey,
	type InviteKey,
	type InviteMeta
} from '#lib/invites.js';
import { JOB_KEYS_ALL } from '#lib/job-wording.js';
import type { Membership } from '#lib/teams.js';
import { servicesInRange } from './db.js';
import { allSlots, serviceSlots, trainingJobOf } from '#lib/slots.js';
import {
	createDocument,
	getBySlug,
	listDocuments,
	publish,
	saveDraft,
	unarchive,
	type Doc,
	type DocResult
} from './documents.js';
import { getJobWording } from './job-wording.js';
import { myInterests } from './interests.js';
import { planFor } from './newcomer.js';
import { teamInputsFor } from './team-members.js';

const DAY_MS = 86_400_000;
const addDays = (iso: string, n: number) =>
	new Date(Date.parse(`${iso.slice(0, 10)}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

const trained = (v: string | null | undefined) =>
	['training', 'trained'].includes((v ?? '').trim().toLowerCase());

/** The published invite rows by key: the flag and any words they carry. Never throws. */
export async function publishedInvites(
	db: D1Database
): Promise<Partial<Record<InviteKey, InviteMeta>>> {
	const out: Partial<Record<InviteKey, InviteMeta>> = {};
	try {
		for (const d of await listDocuments(db, INVITE_KIND)) {
			if (d.status !== 'published' || !d.published || !isInviteKey(d.slug)) continue;
			out[d.slug] = inviteMetaOf(d.published.meta);
		}
	} catch {
		/* the code words stand, nothing is flagged */
	}
	return out;
}

/** Open Sundays per job in the next 8 weeks: distinct days with an empty service slot of that job. */
async function openSundays(
	db: D1Database,
	today: string
): Promise<Partial<Record<InviteKey, number>>> {
	const services = await servicesInRange(db, today, addDays(today, OPEN_WEEKS * 7 - 1));
	const out: Partial<Record<InviteKey, number>> = {};
	for (const key of OPEN_KEYS) {
		const job = TRAINING_COLUMN[key];
		const days = new Set(
			services
				// Any seat of the job, a second camera included.
				.filter(
					(s) =>
						!specialOver(new Date(), s) &&
						serviceSlots(s.slots).some((k) => s.slots[k] === '' && trainingJobOf(k) === job)
				)
				.map((s) => s.date.slice(0, 10))
		);
		if (days.size) out[key] = days.size;
	}
	return out;
}

/** "Not now" marks: the instant each was pressed. */
async function notNowMarks(
	db: D1Database,
	person: string
): Promise<Partial<Record<InviteKey, string>>> {
	const { results } = await db
		.prepare(`SELECT key, at FROM home_marks WHERE person = ? AND key LIKE 'invite:%'`)
		.bind(person)
		.all<{ key: string; at: string }>();
	const out: Partial<Record<InviteKey, string>> = {};
	for (const r of results) {
		const k = r.key.slice(7);
		if (isInviteKey(k)) out[k] = r.at;
	}
	return out;
}

/** A newcomer's quiet weeks end 14 days after their first Sunday (or the day they were first seen). */
async function quietUntil(
	db: D1Database,
	key: string,
	rota: string,
	today: string
): Promise<string | null> {
	const [row, plan] = await Promise.all([
		db
			.prepare(`SELECT first_seen FROM newcomer_welcome WHERE person = ?`)
			.bind(key)
			.first<{ first_seen: string }>(),
		rota ? planFor(db, rota) : null
	]);
	const from = [row?.first_seen?.slice(0, 10), plan?.date?.slice(0, 10)].filter(Boolean).sort();
	if (!from.length) return null;
	const until = addDays(from[from.length - 1]!, NEWCOMER_QUIET_DAYS);
	return until >= today ? until : null;
}

export interface InviteCtx {
	rota: string;
	/** personKey(locals). */
	key: string;
	teams: readonly Membership[];
	today: string;
}

/** The facts `invite.ts` decides from. Never throws: on any error home just has no invitations. */
export async function loadInviteFacts(
	db: D1Database,
	c: InviteCtx
): Promise<InviteFacts | undefined> {
	try {
		const [jobs, docs, open, inputs, interests, marks, quiet] = await Promise.all([
			getJobWording(db),
			publishedInvites(db),
			openSundays(db, c.today),
			teamInputsFor(db, { rota: c.rota, email: '' }, c.today),
			myInterests(db, c.key),
			notNowMarks(db, c.key),
			quietUntil(db, c.key, c.rota, c.today)
		]);
		const who = c.rota.trim().toLowerCase();
		const mine = new Set<InviteKey>();
		for (const k of JOB_KEYS_ALL as readonly JobKey[]) {
			const col = TRAINING_COLUMN[k];
			if (trained(inputs.training?.[col])) mine.add(k);
			if (
				who &&
				inputs.services.some((s) =>
					allSlots(s.slots).some(
						(sl) => trainingJobOf(sl) === col && s.slots[sl]?.trim().toLowerCase() === who
					)
				)
			)
				mine.add(k);
		}
		// A stored Creative row (a social poster, or a lead) already does Social.
		if (c.teams.some((t) => t.team === 'creative' && (!t.derived || t.level === 'lead')))
			mine.add('social');
		return {
			quietUntil: quiet,
			mine: [...mine],
			open,
			looking: INVITE_KEYS.filter((k) => docs[k]?.looking),
			interested: interests.map((i) => ({ key: i.key, at: i.at })),
			notNow: marks,
			words: Object.fromEntries(
				INVITE_KEYS.map((k) => [k, inviteWords(k, jobs, docs[k] ?? null)])
			) as InviteFacts['words']
		};
	} catch (e) {
		console.error('[invites] facts failed', (e as Error).message);
		return undefined;
	}
}

// ---------- the editor ----------

/** The invite document for a key (working copy included), or null before anyone saved. */
export const getInviteDoc = (db: D1Database, key: InviteKey): Promise<Doc | null> =>
	getBySlug(db, INVITE_KIND, key);

/** Save and publish one invite at once. Creates the document on the first save. */
export async function saveInvite(
	db: D1Database,
	key: InviteKey,
	meta: Record<string, unknown>,
	changed: string,
	by: string,
	expectedUpdatedAt?: string,
	now = new Date()
): Promise<DocResult> {
	const title = key === 'social' ? 'Social invitation' : `${key} invitation`;
	let doc = await getBySlug(db, INVITE_KIND, key);
	if (!doc) {
		const made = await createDocument(db, { kind: INVITE_KIND, slug: key, title, meta }, by, now);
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
		{ title, meta, note: changed, expectedUpdatedAt },
		by,
		now
	);
	if (!saved.ok) return saved;
	return publish(db, saved.doc.id, by, changed, now);
}
