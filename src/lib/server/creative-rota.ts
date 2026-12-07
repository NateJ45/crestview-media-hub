// The Creative rota in the hub (docs/CREATIVE-SPLIT-PLAN.md step 5, docs/REFERENCE.md "Creative
// rota in the hub", docs/SWITCH.md "Creative rota in the hub"). Tables: migration 0184.
//
// One switch, the Worker secret CREATIVE_IN_HUB (exactly "on"; unset = off, set only by an admin
// with wrangler). Off, nothing changes for anyone: the Sheet is read and written as before, and
// the 5-minute pull only copies the Sheet's Roster S, Schedule L:M and Training G:H into the
// app-owned tables (`importCreative`, idempotent, never throws) and compares them (the overlap).
// On:
// - the pull stops copying, and `overlayCreative` lays the tables over the snapshot BEFORE it is
//   written to the D1 mirror, so every reader of the rota copy (cover, swaps, "I can't make it",
//   "Ask in turn", "I'll be there", "I can make it after all", the calendar feed, home, the desks,
//   sign-in) sees the hub's Creative rota with no change of its own. This is the one place.
// - `hubCreativeAction` (called by `callAction`, sheet.ts) answers setSlot photo/video,
//   setTraining photo/video and setRosterField creativeRota from D1 with the Sheet's own guarded
//   shape (`expected`, one guarded write, "stale" with what it holds now), so those writes never
//   reach the Sheet. Marks go up only. "I can't make it" sends the Sheet only the AV jobs and
//   frees the Creative ones here (`cantMakeItSplit`).
// - the pull still compares the Sheet's frozen columns with the tables (`compareCreative`) for
//   the Creative Today: words only, never a write.
// AV paths never come here.
import { CREATIVE_ROTA_YES } from '#lib/roster-edit.js';
import {
	CREATIVE_SLOT_KEYS,
	NOT_NEEDED,
	isCreativeSlot,
	type Action,
	type ActionResult,
	type CreativeSlotKey,
	type Person,
	type SheetTrainingJobKey,
	type Snapshot,
	type Training
} from '#lib/rota-types.js';
import { audit } from './db.js';

export interface CreativeEnv {
	CREATIVE_IN_HUB?: string;
}

/** The switch: the Worker secret CREATIVE_IN_HUB is exactly "on". */
export function creativeInHub(env: CreativeEnv | null | undefined): boolean {
	return env?.CREATIVE_IN_HUB === 'on';
}

const TRAINING_VALUES = ['Trained', 'Training', 'Not trained'] as const;
const RANK: Record<string, number> = { '': 0, 'not trained': 0, training: 1, trained: 2 };
const norm = (v: string | null | undefined) => (v ?? '').trim().toLowerCase() || 'not trained';
const rank = (v: string | null | undefined) => RANK[norm(v)] ?? 0;
/** The mark a person has when the tables hold none. */
const NO_MARK = 'Not trained';

// ---------- the tables, read together ----------

export interface CreativeState {
	/** Active members by rota name. */
	members: Set<string>;
	/** Every member row, archived ones included (rota name to archived_at). */
	memberRows: Map<string, string | null>;
	/** Live contact records. */
	contacts: { rota: string; full: string; email: string }[];
	/** Every contact row, archived included. */
	contactRows: Map<string, { full: string; email: string; archived: boolean }>;
	/** "<service id>|<slot>" to the person ('' nobody, '—' not needed). */
	slots: Map<string, string>;
	/** "<full name>|<job>" to the mark. */
	marks: Map<string, string>;
}

export async function readCreative(db: D1Database): Promise<CreativeState> {
	const [m, c, s, k] = await db.batch([
		db.prepare(`SELECT rota, archived_at FROM creative_members`),
		db.prepare(`SELECT rota, full, email, archived_at FROM creative_contacts ORDER BY created_at`),
		db.prepare(`SELECT service_id, slot, person FROM creative_slots`),
		db.prepare(`SELECT name, job, value FROM creative_marks`)
	]);
	const memberRows = new Map<string, string | null>();
	for (const r of m.results as { rota: string; archived_at: string | null }[])
		memberRows.set(r.rota, r.archived_at);
	const contactRows = new Map<string, { full: string; email: string; archived: boolean }>();
	for (const r of c.results as {
		rota: string;
		full: string;
		email: string;
		archived_at: string | null;
	}[])
		contactRows.set(r.rota, { full: r.full, email: r.email, archived: !!r.archived_at });
	return {
		members: new Set([...memberRows].filter(([, a]) => !a).map(([r]) => r)),
		memberRows,
		contacts: [...contactRows]
			.filter(([, v]) => !v.archived)
			.map(([rota, v]) => ({ rota, full: v.full, email: v.email })),
		contactRows,
		slots: new Map(
			(s.results as { service_id: string; slot: string; person: string }[]).map((r) => [
				`${r.service_id}|${r.slot}`,
				r.person
			])
		),
		marks: new Map(
			(k.results as { name: string; job: string; value: string }[]).map((r) => [
				`${r.name}|${r.job}`,
				r.value
			])
		)
	};
}

// ---------- import (switch off) ----------

export interface ImportCounts {
	members: number;
	contacts: number;
	slots: number;
	marks: number;
}

/** Creative-only on the Sheet: on the Creative rota and not On the AV rota. */
const creativeOnly = (p: Person) => !!p.creativeRota && p.status !== 'On rota';

/**
 * Copy the Sheet's Creative columns into the tables, writing only what differs, so running it on
 * every pull is cheap and a second run writes nothing. A person off Roster S is archived, never
 * deleted; a Sunday or mark the Sheet no longer sends is left as it was. Only while the switch is
 * off: `syncFromSheet` never calls it once the hub is the writer.
 */
export async function importCreative(
	db: D1Database,
	snap: Snapshot,
	now = new Date()
): Promise<ImportCounts> {
	const at = now.toISOString();
	const by = 'import';
	const have = await readCreative(db);
	const st: D1PreparedStatement[] = [];
	const counts: ImportCounts = { members: 0, contacts: 0, slots: 0, marks: 0 };

	const sheetMembers = new Set(snap.people.filter((p) => p.creativeRota).map((p) => p.rota));
	for (const rota of sheetMembers) {
		if (have.members.has(rota)) continue;
		counts.members++;
		st.push(
			db
				.prepare(
					`INSERT INTO creative_members (rota, since, archived_at, updated_at, updated_by)
					 VALUES (?1, ?2, NULL, ?2, ?3)
					 ON CONFLICT (rota) DO UPDATE SET archived_at = NULL, updated_at = ?2, updated_by = ?3`
				)
				.bind(rota, at, by)
		);
	}
	for (const rota of have.members) {
		if (sheetMembers.has(rota)) continue;
		counts.members++;
		st.push(
			db
				.prepare(
					`UPDATE creative_members SET archived_at = ?2, updated_at = ?2, updated_by = ?3
					 WHERE rota = ?1 AND archived_at IS NULL`
				)
				.bind(rota, at, by)
		);
	}

	const onlyCreative = new Map(snap.people.filter(creativeOnly).map((p) => [p.rota, p]));
	for (const [rota, p] of onlyCreative) {
		const was = have.contactRows.get(rota);
		const full = (p.full ?? '').trim() || rota;
		const email = (p.email ?? '').trim();
		if (was && !was.archived && was.full === full && was.email === email) continue;
		counts.contacts++;
		st.push(
			db
				.prepare(
					`INSERT INTO creative_contacts (rota, full, email, archived_at, created_at, updated_at, updated_by)
					 VALUES (?1, ?2, ?3, NULL, ?4, ?4, ?5)
					 ON CONFLICT (rota) DO UPDATE SET full = ?2, email = ?3, archived_at = NULL,
					   updated_at = ?4, updated_by = ?5`
				)
				.bind(rota, full, email, at, by)
		);
	}
	for (const [rota, v] of have.contactRows) {
		if (v.archived || onlyCreative.has(rota)) continue;
		counts.contacts++;
		st.push(
			db
				.prepare(
					`UPDATE creative_contacts SET archived_at = ?2, updated_at = ?2, updated_by = ?3
					 WHERE rota = ?1 AND archived_at IS NULL`
				)
				.bind(rota, at, by)
		);
	}

	const sheetSlots = new Set(snap.creativeSlots ?? []);
	for (const s of snap.services) {
		for (const k of CREATIVE_SLOT_KEYS) {
			if (!sheetSlots.has(k)) continue;
			const value = s.slots?.[k] ?? '';
			const was = have.slots.get(`${s.id}|${k}`);
			if (was === value) continue;
			counts.slots++;
			st.push(
				db
					.prepare(
						`INSERT INTO creative_slots (service_id, date, slot, person, updated_at, updated_by)
						 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
						 ON CONFLICT (service_id, slot) DO UPDATE SET date = ?2, person = ?4,
						   updated_at = ?5, updated_by = ?6`
					)
					.bind(s.id, s.date, k, value, at, by)
			);
		}
	}

	const sheetJobs = new Set(snap.trainingJobs ?? []);
	for (const t of snap.training ?? []) {
		for (const k of CREATIVE_SLOT_KEYS) {
			if (!sheetJobs.has(k) || t[k] === undefined) continue;
			const value = String(t[k] ?? '');
			if (have.marks.get(`${t.name}|${k}`) === value) continue;
			counts.marks++;
			st.push(
				db
					.prepare(
						`INSERT INTO creative_marks (name, job, value, updated_at, updated_by)
						 VALUES (?1, ?2, ?3, ?4, ?5)
						 ON CONFLICT (name, job) DO UPDATE SET value = ?3, updated_at = ?4, updated_by = ?5`
					)
					.bind(t.name, k, value, at, by)
			);
		}
	}

	// D1 batches are one transaction each; a first import is a year of Sundays, so chunk it.
	for (let i = 0; i < st.length; i += 80) await db.batch(st.slice(i, i + 80));
	return counts;
}

// ---------- the overlap compare ----------

export interface CreativeDiff {
	kind: 'slot' | 'mark' | 'member';
	/** Sunday id (slot), full name (mark) or rota name (member). */
	key: string;
	/** yyyy-MM-dd for a slot. */
	date?: string;
	job?: CreativeSlotKey;
	sheet: string;
	hub: string;
}

const MAX_DIFFS = 50;

/** The Sheet's Creative columns against the tables. Pure; never writes. */
export function compareCreative(snap: Snapshot, state: CreativeState): CreativeDiff[] {
	const out: CreativeDiff[] = [];
	const sheetSlots = new Set(snap.creativeSlots ?? []);
	for (const s of snap.services) {
		for (const k of CREATIVE_SLOT_KEYS) {
			if (!sheetSlots.has(k)) continue;
			const sheet = s.slots?.[k] ?? '';
			const hub = state.slots.get(`${s.id}|${k}`) ?? '';
			if (sheet !== hub) out.push({ kind: 'slot', key: s.id, date: s.date, job: k, sheet, hub });
		}
	}
	const sheetJobs = new Set(snap.trainingJobs ?? []);
	for (const t of snap.training ?? []) {
		for (const k of CREATIVE_SLOT_KEYS) {
			if (!sheetJobs.has(k) || t[k] === undefined) continue;
			const sheet = String(t[k] ?? '');
			const hub = state.marks.get(`${t.name}|${k}`) ?? NO_MARK;
			if (norm(sheet) !== norm(hub)) out.push({ kind: 'mark', key: t.name, job: k, sheet, hub });
		}
	}
	for (const p of snap.people) {
		const sheet = !!p.creativeRota;
		const hub = state.members.has(p.rota);
		if (sheet !== hub)
			out.push({
				kind: 'member',
				key: p.rota,
				sheet: sheet ? CREATIVE_ROTA_YES : '',
				hub: hub ? CREATIVE_ROTA_YES : ''
			});
	}
	return out;
}

/** Keep the pull's last comparison (one row). Never throws. */
export async function storeOverlap(db: D1Database, diffs: CreativeDiff[], now = new Date()) {
	try {
		await db
			.prepare(
				`INSERT INTO creative_overlap (id, checked_at, total, diffs) VALUES (1, ?1, ?2, ?3)
				 ON CONFLICT (id) DO UPDATE SET checked_at = ?1, total = ?2, diffs = ?3`
			)
			.bind(now.toISOString(), diffs.length, JSON.stringify(diffs.slice(0, MAX_DIFFS)))
			.run();
	} catch (e) {
		console.error('[creative] overlap not stored', (e as Error).message);
	}
}

/** The first pull that saw the switch on, or null: once set, `importCreative` never runs again. */
export async function hubSince(db: D1Database): Promise<string | null> {
	const r = await db
		.prepare(`SELECT hub_since FROM creative_overlap WHERE id = 1`)
		.first<{ hub_since: string | null }>();
	return r?.hub_since ?? null;
}

/** Set `hub_since` once (the first pull with the switch on). Later calls change nothing. */
export async function markHubSince(db: D1Database, now = new Date()): Promise<void> {
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO creative_overlap (id, checked_at, total, diffs, hub_since) VALUES (1, ?1, 0, '[]', ?1)
			 ON CONFLICT (id) DO UPDATE SET hub_since = ?1 WHERE creative_overlap.hub_since IS NULL`
		)
		.bind(at)
		.run();
}

export interface Overlap {
	checkedAt: string;
	total: number;
	diffs: CreativeDiff[];
	/** Set once the hub has been the writer: the import no longer runs. */
	hubSince: string | null;
}

/** The last comparison, for the Creative Today. Null before the first pull or when it fails. */
export async function readOverlap(db: D1Database): Promise<Overlap | null> {
	try {
		const r = await db
			.prepare(`SELECT checked_at, total, diffs, hub_since FROM creative_overlap WHERE id = 1`)
			.first<{ checked_at: string; total: number; diffs: string; hub_since: string | null }>();
		if (!r) return null;
		return {
			checkedAt: r.checked_at,
			total: r.total,
			diffs: JSON.parse(r.diffs) as CreativeDiff[],
			hubSince: r.hub_since
		};
	} catch {
		return null;
	}
}

// ---------- the overlay (switch on) ----------

/** A stamp of the tables: the pull rewrites the mirror when it moves, even if the Sheet has not. */
export async function creativeStamp(db: D1Database): Promise<string> {
	const r = await db
		.prepare(
			`SELECT
			   (SELECT count(*) || ':' || ifnull(max(updated_at), '') FROM creative_members) || '|' ||
			   (SELECT count(*) || ':' || ifnull(max(updated_at), '') FROM creative_contacts) || '|' ||
			   (SELECT count(*) || ':' || ifnull(max(updated_at), '') FROM creative_slots) || '|' ||
			   (SELECT count(*) || ':' || ifnull(max(updated_at), '') FROM creative_marks) AS stamp`
		)
		.first<{ stamp: string }>();
	return `hub:${r?.stamp ?? ''}`;
}

/** Photo / Video pick list, the Sheet's 1.10 rule: "—", then On rota, Creative rota or a mark. */
export function pickList(people: Person[], training: Training[], job: CreativeSlotKey): string[] {
	const marked = new Set(
		training.filter((t) => rank(t[job]) >= 1).map((t) => t.name.trim().toLowerCase())
	);
	return [
		NOT_NEEDED,
		...people
			.filter(
				(p) =>
					p.status === 'On rota' ||
					!!p.creativeRota ||
					marked.has((p.full ?? '').trim().toLowerCase())
			)
			.map((p) => p.rota)
	];
}

/**
 * Lay the tables over a snapshot (in place) before it is written to the mirror: membership,
 * Photo and Video on every Sunday, the marks, the pick lists, and the contact-record people the
 * Roster does not have (so they appear, and may sign in, like any Creative rota person).
 */
export function overlayCreative(snap: Snapshot, state: CreativeState): Snapshot {
	const known = new Set(snap.people.map((p) => p.rota.toLowerCase()));
	const emails = new Set(
		snap.people.map((p) => (p.email ?? '').trim().toLowerCase()).filter(Boolean)
	);
	for (const p of snap.people) {
		if (state.members.has(p.rota)) p.creativeRota = true;
		else delete p.creativeRota;
	}
	for (const c of state.contacts) {
		if (!state.members.has(c.rota) || known.has(c.rota.toLowerCase())) continue;
		const email = c.email.trim();
		snap.people.push({
			rota: c.rota,
			full: c.full,
			status: 'Not on rota',
			// An address the Roster already holds stays the Roster person's.
			email: email && !emails.has(email.toLowerCase()) ? email : '',
			services: '',
			maxPerMonth: '',
			best: '',
			prefs: { never: '', notRunning: '', with: '', notWith: '', fav: '' },
			until: null,
			colour: '',
			creativeRota: true
		});
		known.add(c.rota.toLowerCase());
	}
	for (const s of snap.services) {
		for (const k of CREATIVE_SLOT_KEYS) s.slots[k] = state.slots.get(`${s.id}|${k}`) ?? '';
	}
	snap.training = snap.training ?? [];
	const names = new Set(snap.training.map((t) => t.name));
	for (const p of snap.people) {
		const full = (p.full ?? '').trim();
		if (!p.creativeRota || !full || names.has(full)) continue;
		// A Creative person with no Training row gets one, so a sign-off has somewhere to land.
		snap.training.push({
			name: full,
			camera: NO_MARK,
			sound: NO_MARK,
			pro: NO_MARK,
			stream: NO_MARK,
			note: ''
		});
		names.add(full);
	}
	for (const t of snap.training) {
		for (const k of CREATIVE_SLOT_KEYS) t[k] = state.marks.get(`${t.name}|${k}`) ?? NO_MARK;
	}
	snap.creativeSlots = [...CREATIVE_SLOT_KEYS];
	const jobs = new Set<SheetTrainingJobKey>(
		snap.trainingJobs ?? ['camera', 'sound', 'pro', 'stream']
	);
	for (const k of CREATIVE_SLOT_KEYS) jobs.add(k);
	snap.trainingJobs = [...jobs];
	snap.choices = snap.choices ?? {
		services: [],
		maxPerMonth: [],
		contact: [],
		training: [...TRAINING_VALUES],
		slots: {}
	};
	snap.choices.slots = snap.choices.slots ?? {};
	for (const k of CREATIVE_SLOT_KEYS)
		snap.choices.slots[k] = pickList(snap.people, snap.training, k);
	return snap;
}

// ---------- writes (switch on) ----------

const HUB_VERSION = 'hub';
const ok = (): ActionResult => ({ ok: true, version: HUB_VERSION });
const stale = (current: string): ActionResult => ({ ok: false, reason: 'stale', current });
const invalid = (message: string): ActionResult => ({ ok: false, reason: 'invalid', message });
const notFound = (message: string): ActionResult => ({ ok: false, reason: 'not_found', message });

/** True for the writes the hub answers itself while the switch is on. */
export function isCreativeAction(a: Action): boolean {
	return (
		(a.action === 'setSlot' && isCreativeSlot(a.slot)) ||
		(a.action === 'setTraining' && isCreativeSlot(a.job)) ||
		(a.action === 'setRosterField' && a.field === 'creativeRota')
	);
}

async function mirrorPeople(db: D1Database): Promise<Person[]> {
	const { results } = await db
		.prepare(`SELECT rota, full, status, creative_rota FROM people ORDER BY sort`)
		.all<{ rota: string; full: string; status: string; creative_rota: number }>();
	return results.map((r) => ({
		rota: r.rota,
		full: r.full,
		status: r.status,
		email: '',
		services: '',
		maxPerMonth: '',
		best: '',
		prefs: { never: '', notRunning: '', with: '', notWith: '', fav: '' },
		until: null,
		colour: '',
		...(r.creative_rota ? { creativeRota: true } : {})
	}));
}

async function mirrorTraining(db: D1Database): Promise<Training[]> {
	const { results } = await db
		.prepare(`SELECT name, photo, video FROM training`)
		.all<{ name: string; photo: string | null; video: string | null }>();
	return results.map((r) => ({
		name: r.name,
		camera: '',
		sound: '',
		pro: '',
		stream: '',
		note: '',
		photo: r.photo ?? NO_MARK,
		video: r.video ?? NO_MARK
	}));
}

async function setSlotHub(
	db: D1Database,
	a: Extract<Action, { action: 'setSlot' }>,
	at: string
): Promise<ActionResult> {
	const job = a.slot as CreativeSlotKey;
	const row = await db
		.prepare(`SELECT id, date FROM services WHERE id = ?`)
		.bind(a.id)
		.first<{ id: string; date: string }>();
	if (!row) return notFound('That Sunday is not on the rota.');
	const value = String(a.value ?? '').trim();
	if (value && value !== NOT_NEEDED) {
		const [people, training] = await Promise.all([mirrorPeople(db), mirrorTraining(db)]);
		if (!pickList(people, training, job).includes(value))
			return invalid(`${value} is not on the Creative rota for this job`);
	}
	const read = async () =>
		(
			await db
				.prepare(`SELECT person FROM creative_slots WHERE service_id = ? AND slot = ?`)
				.bind(a.id, job)
				.first<{ person: string }>()
		)?.person ?? null;
	const was = await read();
	const current = was ?? '';
	if (a.expected !== undefined && a.expected !== current) return stale(current);
	if (current === value) return ok();
	// One guarded write naming the value it leaves: a missing row reads as '' and is inserted
	// only if it is still missing (a race loses with "stale").
	const res =
		was === null
			? await db
					.prepare(
						`INSERT INTO creative_slots (service_id, date, slot, person, updated_at, updated_by)
						 VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (service_id, slot) DO NOTHING`
					)
					.bind(a.id, row.date, job, value, at, a.by)
					.run()
			: await db
					.prepare(
						`UPDATE creative_slots SET person = ?3, updated_at = ?4, updated_by = ?5
						 WHERE service_id = ?1 AND slot = ?2 AND person = ?6`
					)
					.bind(a.id, job, value, at, a.by, was)
					.run();
	if (!res.meta.changes) return stale((await read()) ?? '');
	await audit(db, a.by, 'creative:slot', { id: a.id, slot: job });
	return ok();
}

async function setTrainingHub(
	db: D1Database,
	a: Extract<Action, { action: 'setTraining' }>,
	at: string
): Promise<ActionResult> {
	const job = a.job as CreativeSlotKey;
	const value = TRAINING_VALUES.find((v) => v === a.value);
	if (!value) return invalid('a mark is Trained, Training or Not trained');
	const row = await db
		.prepare(`SELECT name FROM training WHERE name = ?`)
		.bind(a.name)
		.first<{ name: string }>();
	if (!row) return notFound('That person has no training row.');
	const read = async () =>
		(
			await db
				.prepare(`SELECT value FROM creative_marks WHERE name = ? AND job = ?`)
				.bind(a.name, job)
				.first<{ value: string }>()
		)?.value ?? null;
	const was = await read();
	const current = was ?? NO_MARK;
	if (a.expected !== undefined && norm(a.expected) !== norm(current)) return stale(current);
	if (norm(current) === norm(value)) return ok();
	if (rank(value) < rank(current)) return invalid('marks only go up in the hub');
	const res =
		was === null
			? await db
					.prepare(
						`INSERT INTO creative_marks (name, job, value, updated_at, updated_by)
						 VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (name, job) DO NOTHING`
					)
					.bind(a.name, job, value, at, a.by)
					.run()
			: await db
					.prepare(
						`UPDATE creative_marks SET value = ?3, updated_at = ?4, updated_by = ?5
						 WHERE name = ?1 AND job = ?2 AND value = ?6`
					)
					.bind(a.name, job, value, at, a.by, was)
					.run();
	if (!res.meta.changes) return stale((await read()) ?? NO_MARK);
	await audit(db, a.by, 'creative:mark', { job });
	return ok();
}

async function setMemberHub(
	db: D1Database,
	a: Extract<Action, { action: 'setRosterField' }>,
	at: string
): Promise<ActionResult> {
	const value = String(a.value ?? '');
	if (value !== '' && value !== CREATIVE_ROTA_YES)
		return invalid('creativeRota must be Yes or blank');
	const person = await db
		.prepare(
			`SELECT rota FROM people WHERE rota = ?1 UNION ALL SELECT rota FROM creative_contacts WHERE rota = ?1`
		)
		.bind(a.name)
		.first<{ rota: string }>();
	if (!person) return notFound('That person is not on the Roster or in the hub.');
	const read = async () =>
		(await db
			.prepare(`SELECT 1 AS on_rota FROM creative_members WHERE rota = ? AND archived_at IS NULL`)
			.bind(a.name)
			.first())
			? CREATIVE_ROTA_YES
			: '';
	const current = await read();
	if (a.expected !== undefined && a.expected !== current) return stale(current);
	if (current === value) return ok();
	const res = value
		? await db
				.prepare(
					`INSERT INTO creative_members (rota, since, archived_at, updated_at, updated_by)
					 VALUES (?1, ?2, NULL, ?2, ?3)
					 ON CONFLICT (rota) DO UPDATE SET archived_at = NULL, updated_at = ?2, updated_by = ?3
					 WHERE creative_members.archived_at IS NOT NULL`
				)
				.bind(a.name, at, a.by)
				.run()
		: await db
				.prepare(
					`UPDATE creative_members SET archived_at = ?2, updated_at = ?2, updated_by = ?3
					 WHERE rota = ?1 AND archived_at IS NULL`
				)
				.bind(a.name, at, a.by)
				.run();
	if (!res.meta.changes) return stale(await read());
	await audit(db, a.by, value ? 'creative:join' : 'creative:leave', {});
	return ok();
}

/**
 * The hub's answer to a Creative write while the switch is on, or null for anything else (which
 * goes to the Sheet as before). Never throws: a failure is "error" and nothing is written.
 */
export async function hubCreativeAction(
	db: D1Database,
	a: Action,
	now = new Date()
): Promise<ActionResult | null> {
	if (!isCreativeAction(a)) return null;
	const at = now.toISOString();
	try {
		if (a.action === 'setSlot') return await setSlotHub(db, a, at);
		if (a.action === 'setTraining') return await setTrainingHub(db, a, at);
		if (a.action === 'setRosterField') return await setMemberHub(db, a, at);
	} catch (e) {
		console.error('[creative] hub write failed', (e as Error).message);
		return { ok: false, reason: 'error', message: 'The hub could not save that.' };
	}
	return null;
}

/**
 * "I can't make it" with the switch on: the Sheet hears only the AV jobs (`expected` without
 * photo / video, possibly empty: it still adds them to Away and the Swap Log), and the Creative
 * jobs are freed here only after the Sheet said yes, each with `expected` = the person.
 */
export async function cantMakeItSplit(
	db: D1Database,
	a: Extract<Action, { action: 'cantMakeIt' }>,
	send: (a: Action) => Promise<ActionResult>,
	now = new Date()
): Promise<ActionResult> {
	const parts = (a.expected ?? '')
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean);
	const creative = parts.filter(isCreativeSlot);
	if (!creative.length) return send(a);
	const holding = await Promise.all(
		creative.map(
			async (k) =>
				(
					await db
						.prepare(`SELECT person FROM creative_slots WHERE service_id = ? AND slot = ?`)
						.bind(a.id, k)
						.first<{ person: string }>()
				)?.person ?? ''
		)
	);
	if (holding.some((p) => p !== a.by)) return stale(creative.join(','));
	const res = await send({ ...a, expected: parts.filter((k) => !isCreativeSlot(k)).join(',') });
	if (!res.ok) return res;
	for (const k of creative) {
		const r = await hubCreativeAction(
			db,
			{ action: 'setSlot', by: a.by, id: a.id, slot: k, value: '', expected: a.by },
			now
		);
		if (r && !r.ok) console.error('[creative] could not free a Creative job', r.reason);
	}
	return res;
}

// ---------- a new Creative-only person (switch on) ----------

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

export type ContactOutcome =
	{ ok: true; rota: string } | { ok: false; message: string; field?: 'full' | 'email' | 'rota' };

/**
 * A contact record and Creative rota membership for someone with no Roster row: rota name, full
 * name, email (never a phone). The rota name and the address must be new to the Roster and the
 * hub. Audited by id only.
 */
export async function addCreativeContact(
	db: D1Database,
	by: string,
	input: { full: string; email: string; rota?: string },
	now = new Date()
): Promise<ContactOutcome> {
	const full = input.full.trim().replace(/\s+/g, ' ');
	const email = input.email.trim().toLowerCase();
	if (!full || full.length > 80 || /[<>@\d]/.test(full))
		return { ok: false, message: 'Type their first and last name.', field: 'full' };
	if (!EMAIL.test(email) || email.length > 254)
		return { ok: false, message: 'That does not look like one email address.', field: 'email' };
	const rota = (input.rota?.trim() || full.split(' ')[0]).slice(0, 40);
	if (!/^[\p{L}][\p{L} '.-]*$/u.test(rota))
		return { ok: false, message: 'A rota name is letters only.', field: 'rota' };
	const [taken, mail] = await Promise.all([
		db
			.prepare(
				`SELECT 1 FROM people WHERE lower(rota) = lower(?1)
				 UNION ALL SELECT 1 FROM creative_contacts WHERE lower(rota) = lower(?1)`
			)
			.bind(rota)
			.first(),
		db
			.prepare(
				`SELECT 1 FROM people WHERE lower(email) = ?1
				 UNION ALL SELECT 1 FROM creative_contacts WHERE lower(email) = ?1 AND archived_at IS NULL`
			)
			.bind(email)
			.first()
	]);
	if (taken)
		return {
			ok: false,
			message: `Someone is already called ${rota} on the rota. Give them another rota name.`,
			field: 'rota'
		};
	if (mail)
		return { ok: false, message: 'Someone already has that email address.', field: 'email' };
	const at = now.toISOString();
	await db.batch([
		db
			.prepare(
				`INSERT INTO creative_contacts (rota, full, email, archived_at, created_at, updated_at, updated_by)
				 VALUES (?1, ?2, ?3, NULL, ?4, ?4, ?5)`
			)
			.bind(rota, full, email, at, by),
		db
			.prepare(
				`INSERT INTO creative_members (rota, since, archived_at, updated_at, updated_by)
				 VALUES (?1, ?2, NULL, ?2, ?3)
				 ON CONFLICT (rota) DO UPDATE SET archived_at = NULL, updated_at = ?2, updated_by = ?3`
			)
			.bind(rota, at, by)
	]);
	await audit(db, by, 'creative:contact', {});
	return { ok: true, rota };
}
