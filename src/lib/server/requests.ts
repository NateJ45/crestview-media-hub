// "I can't make it" that leads to a covered slot, without anyone chasing (Hub CMS 10).
// 1. The volunteer sees who could cover before sending, and can say who has already agreed
//    (declines, recorded only after the Sheet took the "can't make it").
// 2. A coordinator asks one person in the app (slot_requests, one open ask per slot).
// 3. The person answers on /my. A yes fills the slot through the Sheet's signed setSlot with
//    expected '' (so a slot filled meanwhile is refused, never overwritten); a no, or no answer
//    in 48 hours, hands it back to the coordinator.
// No email or text is sent from here. App-owned tables; the Sheet stays the master for the slot.
import { creativeTeam, slotTeam } from '#lib/rota-teams.js';
import { creativeRoleRows } from './creative-team.js';
import { placeOn } from '#lib/service-words.js';
import {
	NOT_NEEDED,
	isCreativeSlot,
	type Person,
	type Service,
	type SlotKey,
	type Training
} from '#lib/rota-types.js';
import { SLOT_INFO, serviceWords } from '#lib/admin-info.js';
import { TOLD } from '#lib/cant-words.js';
import { allSlots, isSlotKey, isTeamSeat, slotsHeld } from '#lib/slots.js';
import { JOBS, longDate, type JobService, type JobTone } from '#lib/team.js';
import { fillCandidates, type Candidate } from './admin-fill.js';
import { isStepKind, signedOff } from '#lib/training-paths.js';
import {
	addDays,
	audit,
	getMeta,
	getService,
	listChecklists,
	listPeople,
	listTraining,
	servicesInRange,
	todayIso
} from './db.js';
import { toCard } from './team-sundays.js';
import { progressFor } from './training-paths.js';
import { specialOver } from '#lib/service-day.js';
import { recordDeclines } from './declines.js';
import { avPlace, isServing, servingOver, servingThen } from './serving-then.js';
import { storeConfirmation } from './confirmations.js';
import { callAction } from './sheet.js';
import { sheetByFor } from './sheet-by.js';
import { refusalWords, type Deps } from './team-actions.js';

export const REQUEST_HOURS = 48;
/** A yes stuck mid-write longer than this goes back to open (the Worker died mid-call). */
const CLAIM_MS = 2 * 60_000;

export type RequestStatus =
	'open' | 'answering' | 'yes' | 'no' | 'expired' | 'taken' | 'withdrawn' | 'failed';

export interface SlotRequest {
	id: string;
	serviceId: string;
	slot: SlotKey;
	asked: string;
	askedBy: string;
	askedAt: string;
	expiresAt: string;
	status: RequestStatus;
	answeredAt: string | null;
	outcome: string;
	/** The "Ask in turn" cascade that made this ask (cover-cascade.ts), or null for a plain ask. */
	cascadeId: string | null;
	/** Who suggested them on "I can't make it" (suggested-asks.ts); null for a leader's own ask. */
	suggestedBy: string | null;
}

export interface Decline {
	serviceId: string;
	slot: SlotKey;
	person: string;
	suggested: string;
	at: string;
	/** The form said the person suggested would be asked, so the hub asks them (suggested-asks.ts). */
	told: boolean;
}

interface RequestRow {
	id: string;
	service_id: string;
	slot: string;
	asked: string;
	asked_by: string;
	asked_at: string;
	expires_at: string;
	status: string;
	answered_at: string | null;
	outcome: string;
	cascade_id?: string | null;
	suggested_by?: string | null;
}

const toRequest = (r: RequestRow): SlotRequest => ({
	id: r.id,
	serviceId: r.service_id,
	slot: r.slot as SlotKey,
	asked: r.asked,
	askedBy: r.asked_by,
	askedAt: r.asked_at,
	expiresAt: r.expires_at,
	status: r.status as RequestStatus,
	answeredAt: r.answered_at,
	outcome: r.outcome,
	cascadeId: r.cascade_id ?? null,
	suggestedBy: r.suggested_by ?? null
});

/** Why a second ask has to wait. */
const waitWords = (r: SlotRequest): string =>
	r.suggestedBy
		? `The hub has asked ${r.asked}, because ${r.suggestedBy} suggested them. Wait for their answer, or take that ask back first.`
		: `${r.askedBy} already asked ${r.asked}. Wait for their answer, or take that ask back first.`;

/** "Sound, Traditional" ("Photo, both services"). */
export function slotWords(slot: SlotKey, place?: string): string {
	const i = SLOT_INFO[slot];
	return `${i.job}, ${place || serviceWords(i.service)}`;
}

const addHours = (iso: string, h: number) =>
	new Date(Date.parse(iso) + h * 3_600_000).toISOString();

// ---------- who could cover ----------

/**
 * Who could cover `slot` on row `serviceId` if `leaving` gave up their jobs on it: the
 * overview's "who could fill" rules (trained or training, on rota, free, not away, happy with
 * the service, under their monthly maximum), run as if that row had them away.
 * `services` should be the window the overview uses, so load and monthly counts match.
 */
export function coverFor(
	services: Service[],
	people: Person[],
	training: Training[],
	serviceId: string,
	leaving: string,
	sundaySteps: Map<string, number> = new Map(),
	max = 4,
	/** The Creative team (`creativeTeam`, rota-teams.ts), for a freed Photo or Video. */
	creativePool?: ReadonlySet<string>
): Partial<Record<SlotKey, Candidate[]>> {
	const row = services.find((s) => s.id === serviceId);
	if (!row) return {};
	const mine = slotsHeld(row.slots, leaving);
	if (!mine.length) return {};
	const freed: Service = {
		...row,
		slots: { ...row.slots },
		away: row.away.includes(leaving) ? row.away : [...row.away, leaving]
	};
	for (const k of mine) freed.slots[k] = '';
	const rows = services.map((s) => (s.id === serviceId ? freed : s));
	const out: Partial<Record<SlotKey, Candidate[]>> = {};
	// A freed Photo or Video is not a normal gap: name it so the cover search treats it as open.
	const alsoOpen = new Set(mine.filter(isCreativeSlot).map((k) => `${serviceId}:${k}`));
	for (const f of fillCandidates(
		rows,
		people,
		training,
		max,
		sundaySteps,
		alsoOpen,
		undefined,
		creativePool
	)) {
		if (f.id === serviceId && mine.includes(f.slot)) out[f.slot] = f.candidates;
	}
	return out;
}

// ---------- declines ----------

/** The latest decline per slot on these rows, keyed `serviceId:slot`. */
export async function declinesFor(
	db: D1Database,
	serviceIds: string[]
): Promise<Map<string, Decline>> {
	const out = new Map<string, Decline>();
	if (!serviceIds.length) return out;
	const marks = serviceIds.map(() => '?').join(',');
	const { results } = await db
		.prepare(
			`SELECT service_id, slot, person, suggested, at, told FROM declines
			 WHERE service_id IN (${marks})
			   -- One a leader wrote down and took back was never theirs.
			   AND NOT (recorded_by IS NOT NULL AND returned_at IS NOT NULL) ORDER BY at`
		)
		.bind(...serviceIds)
		.all<{
			service_id: string;
			slot: string;
			person: string;
			suggested: string;
			at: string;
			told: number | null;
		}>();
	for (const r of results) {
		if (!isSlotKey(r.slot)) continue;
		out.set(`${r.service_id}:${r.slot}`, {
			serviceId: r.service_id,
			slot: r.slot,
			person: r.person,
			suggested: r.suggested,
			at: r.at,
			told: r.told === TOLD && slotTeam(r.slot) === 'av'
		});
	}
	return out;
}

/**
 * Keep only suggestions that are one of the listed cover names for that slot (a typed or
 * tampered name is dropped, never stored).
 */
export function cleanSuggestions(
	form: FormData,
	cover: Partial<Record<SlotKey, { name: string }[]>>
): Partial<Record<SlotKey, string>> {
	const out: Partial<Record<SlotKey, string>> = {};
	for (const k of Object.keys(cover) as SlotKey[]) {
		const v = String(form.get(`suggest_${k}`) ?? '');
		if (v && cover[k]?.some((c) => c.name === v)) out[k] = v;
	}
	return out;
}

export { recordDeclines };

// ---------- requests ----------

/**
 * Close open asks past their time, and free a yes that never finished writing. True when it wrote
 * something, so a reader that started beside it knows to read again (`besideSweep`).
 */
export async function expireRequests(
	db: D1Database,
	now = new Date().toISOString()
): Promise<boolean> {
	const stuck = new Date(Date.parse(now) - CLAIM_MS).toISOString();
	// Usually nothing is due: a plain read first, so a page that only looks (the bell, Needs you)
	// does not write and empty the request's read cache (docs/PERFORMANCE.md "The frame load").
	const due = await db
		.prepare(
			`SELECT 1 AS d FROM slot_requests
			 WHERE (status = 'open' AND expires_at <= ?1) OR (status = 'answering' AND answered_at <= ?2)
			 LIMIT 1`
		)
		.bind(now, stuck)
		.first();
	if (!due) return false;
	await db.batch([
		db
			.prepare(
				`UPDATE slot_requests SET status = 'expired', answered_at = ?1,
				 outcome = CASE WHEN cascade_id IS NULL
				   THEN 'No answer in ${REQUEST_HOURS} hours' ELSE 'No answer in time' END
				 WHERE status = 'open' AND expires_at <= ?1`
			)
			.bind(now),
		db
			.prepare(
				`UPDATE slot_requests SET status = 'open', answered_at = NULL
				 WHERE status = 'answering' AND answered_at <= ?`
			)
			.bind(stuck)
	]);
	return true;
}

async function getRequest(db: D1Database, id: string): Promise<SlotRequest | null> {
	const r = await db
		.prepare(`SELECT * FROM slot_requests WHERE id = ?`)
		.bind(id)
		.first<RequestRow>();
	return r ? toRequest(r) : null;
}

async function openFor(db: D1Database, serviceId: string, slot: SlotKey) {
	const r = await db
		.prepare(
			`SELECT * FROM slot_requests WHERE service_id = ? AND slot = ? AND status IN ('open', 'answering')`
		)
		.bind(serviceId, slot)
		.first<RequestRow>();
	return r ? toRequest(r) : null;
}

/** Every ask on these rows, oldest first (the overview shows the latest and who said no). */
export async function requestsFor(db: D1Database, serviceIds: string[]): Promise<SlotRequest[]> {
	if (!serviceIds.length) return [];
	const marks = serviceIds.map(() => '?').join(',');
	const { results } = await db
		.prepare(`SELECT * FROM slot_requests WHERE service_id IN (${marks}) ORDER BY asked_at`)
		.bind(...serviceIds)
		.all<RequestRow>();
	return results.map(toRequest);
}

export type AskOutcome =
	{ ok: true; message: string; request: SlotRequest } | { ok: false; message: string };

export interface AskInput {
	serviceId: string;
	slot: string;
	asked: string;
	/** Everyone who could cover that slot now (the overview's list, uncut). */
	candidates: string[];
}

/** An ask made by "Ask in turn": which cascade and step, and when this person's turn ends. */
export interface CascadeAsk {
	cascadeId: string;
	step: number;
	expiresAt: string;
}

/**
 * A coordinator asks one person to take one open slot. One open ask per slot. The cascade
 * (cover-cascade.ts) asks through here too, as the coordinator who started it, so there is
 * one ask and one way to a yes.
 */
export async function askToCover(
	db: D1Database,
	by: string,
	input: AskInput,
	today: string,
	now = new Date().toISOString(),
	cascade?: CascadeAsk,
	/** Set when the ask comes from "I can't make it, but they could" (suggested-asks.ts). */
	suggestedBy: string | null = null
): Promise<AskOutcome> {
	const { serviceId, slot, asked } = input;
	if (!isSlotKey(slot)) return { ok: false, message: 'That job is not one the Schedule has.' };
	await expireRequests(db, now);
	const s = await getService(db, serviceId);
	if (!s || s.date < today || specialOver(new Date(now), s))
		return { ok: false, message: 'That service is no longer ahead.' };
	if (s.slots[slot] !== '') {
		return { ok: false, message: `That job is already filled: ${s.slots[slot]}.` };
	}
	if (!input.candidates.includes(asked)) {
		return {
			ok: false,
			message: `${asked || 'That person'} is not free and trained for this one any more.`
		};
	}
	const open = await openFor(db, serviceId, slot);
	if (open) return { ok: false, message: waitWords(open) };
	const request: SlotRequest = {
		id: crypto.randomUUID(),
		serviceId,
		slot,
		asked,
		askedBy: by,
		askedAt: now,
		expiresAt: cascade?.expiresAt ?? addHours(now, REQUEST_HOURS),
		status: 'open',
		answeredAt: null,
		outcome: '',
		cascadeId: cascade?.cascadeId ?? null,
		suggestedBy
	};
	try {
		await db
			.prepare(
				`INSERT INTO slot_requests
				 (id, service_id, slot, asked, asked_by, asked_at, expires_at, cascade_id, cascade_step, suggested_by)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				request.id,
				serviceId,
				slot,
				asked,
				by,
				now,
				request.expiresAt,
				cascade?.cascadeId ?? null,
				cascade?.step ?? null,
				suggestedBy
			)
			.run();
	} catch (e) {
		// Two coordinators at once: the unique index lets only the first in.
		const other = await openFor(db, serviceId, slot);
		if (other) return { ok: false, message: waitWords(other) };
		throw e;
	}
	await audit(db, by, 'askToCover', {
		id: request.id,
		serviceId,
		slot,
		asked,
		...(cascade ? { cascade: cascade.cascadeId, step: cascade.step } : {})
	});
	return {
		ok: true,
		message: `Asked ${asked}. They will see it on My Schedule. Nobody is emailed.`,
		request
	};
}

/** A coordinator takes an open ask back (to ask someone else). */
export async function withdrawRequest(
	db: D1Database,
	by: string,
	id: string,
	now = new Date().toISOString()
): Promise<{ ok: boolean; message: string }> {
	const r = await db
		.prepare(
			`UPDATE slot_requests SET status = 'withdrawn', answered_at = ?, outcome = ?
			 WHERE id = ? AND status = 'open'`
		)
		.bind(now, `Taken back by ${by}`, id)
		.run();
	if (!r.meta.changes)
		return { ok: false, message: 'That ask has already been answered or closed.' };
	await audit(db, by, 'withdrawRequest', { id });
	return { ok: true, message: 'Ask taken back. You can ask someone else now.' };
}

/**
 * The person who suggested somebody has their place back, so nobody is needed for it. Returns who had
 * been asked and not answered yet.
 */
export async function withdrawSuggested(
	db: D1Database,
	by: string,
	serviceId: string,
	slots: readonly SlotKey[],
	now = new Date().toISOString()
): Promise<string[]> {
	const { results } = await db
		.prepare(
			`UPDATE slot_requests SET status = 'withdrawn', answered_at = ?1, outcome = 'Not needed any more'
			 WHERE service_id = ?2 AND suggested_by = ?3 AND status = 'open'
			   AND slot IN (SELECT value FROM json_each(?4)) RETURNING asked`
		)
		.bind(now, serviceId, by, JSON.stringify(slots))
		.all<{ asked: string }>();
	return (results ?? []).map((r) => r.asked);
}

export interface MyRequest {
	id: string;
	serviceId: string;
	date: string;
	slot: SlotKey;
	job: string;
	service: JobService;
	askedBy: string;
	/** True when a teammate suggested them, so nobody but the leaders looks for someone else. */
	suggested?: boolean;
	expiresAt: string;
	special: boolean;
	note: string;
	/** The job's colour key (Photo and Video have their own). */
	tone: JobTone;
	/** "9:30", or null on a special service (its note has the time). */
	time: string | null;
	/** When to arrive for it, or null with no time. */
	arrive: string | null;
	room: string;
	/** First names already on that service (never the reader, never an open job). */
	with: string[];
	/** The church's date the ask runs until (yyyy-MM-dd): shown as a day, never as time left. */
	answerBy: string;
}

const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

/** Open asks for this person, soonest Sunday first (closing any that have run out). */
export async function myRequests(
	db: D1Database,
	rota: string,
	today: string,
	now = new Date().toISOString()
): Promise<MyRequest[]> {
	await expireRequests(db, now);
	const { results } = await db
		.prepare(`SELECT * FROM slot_requests WHERE asked = ? AND status = 'open' ORDER BY asked_at`)
		.bind(rota)
		.all<RequestRow>();
	const out: MyRequest[] = [];
	if (!results.length) return out;
	// The facts someone needs to decide (the same cut as This Sunday: times, the room and first
	// names; never a contact). Read once, only when there is an ask.
	const [meta, lists] = await Promise.all([getMeta(db), listChecklists(db)]);
	const setup = meta?.setup ?? null;
	for (const r of results.map(toRequest)) {
		const s = await getService(db, r.serviceId);
		if (!s || s.date < today || s.slots[r.slot] !== '' || specialOver(new Date(now), s)) continue;
		// The job as it would be theirs: the ticket's own times and room.
		const mine = toCard(
			{ ...s, slots: { ...s.slots, [r.slot]: rota } },
			rota,
			setup,
			lists,
			today
		).jobs.find((j) => j.slot === r.slot);
		const service = SLOT_INFO[r.slot].service;
		const beside = allSlots(s.slots)
			.filter((k) => k !== r.slot && (JOBS[k].service === service || service === 'Both services'))
			.map((k) => s.slots[k] ?? '')
			.filter((n) => n && n !== NOT_NEEDED && n !== rota)
			.map(firstName);
		out.push({
			id: r.id,
			serviceId: r.serviceId,
			date: s.date,
			slot: r.slot,
			job: SLOT_INFO[r.slot].job,
			service: SLOT_INFO[r.slot].service,
			askedBy: r.askedBy,
			...(r.suggestedBy ? { suggested: true } : {}),
			expiresAt: r.expiresAt,
			special: s.special,
			note: s.note,
			tone: JOBS[r.slot].tone,
			time: mine?.time ?? null,
			arrive: mine?.arrive ?? null,
			room: mine?.room ?? '',
			with: [...new Set(beside)],
			answerBy: todayIso(new Date(r.expiresAt))
		});
	}
	return out.sort((a, b) => a.date.localeCompare(b.date));
}

export type AnswerOutcome = { ok: boolean; filled?: boolean; message: string };

async function close(
	db: D1Database,
	id: string,
	status: RequestStatus,
	outcome: string,
	now: string
) {
	await db
		.prepare(
			`UPDATE slot_requests SET status = ?, answered_at = ?, outcome = ?
			 WHERE id = ? AND status IN ('open', 'answering')`
		)
		.bind(status, now, outcome, id)
		.run();
}

export const CLOSED_WORDS: Partial<Record<RequestStatus, string>> = {
	expired: 'This ask has closed, so the leaders are finding someone else. Thank you anyway.',
	withdrawn: 'The leaders no longer need you for this one. Thank you anyway.',
	taken: 'Someone else has already taken this one. Thank you anyway.',
	yes: 'You already said yes to this one. Thank you!',
	no: 'You already answered this one. Thank you.',
	failed: 'This ask has closed. The leaders will be in touch.'
};
/** The place itself has gone, or the person it was for is back. */
export const GONE_WORDS = 'This one is not needed any more. Thank you anyway.';

/**
 * The asked person's Yes or No. The person is always the signed-in one. A yes writes the
 * slot through setSlot as the coordinator who asked (the Sheet lets only coordinators set
 * slots), with expected '' so a slot filled meanwhile is refused and nothing is overwritten.
 */
export async function answerRequest(
	d: Deps,
	rota: string,
	id: string,
	answer: 'yes' | 'no',
	today: string,
	now = new Date().toISOString()
): Promise<AnswerOutcome> {
	await expireRequests(d.db, now);
	const r = await getRequest(d.db, id);
	if (!r || r.asked !== rota) return { ok: false, message: 'That ask is not there any more.' };
	if (r.status === 'answering') {
		return { ok: false, message: 'Your answer is being saved. Give it a moment.' };
	}
	if (r.status !== 'open') {
		return { ok: false, message: CLOSED_WORDS[r.status] ?? 'This ask has closed.' };
	}
	// A suggestion is not the suggester's to follow up: the leaders do.
	const next = r.suggestedBy ? 'The leaders' : r.askedBy;
	if (answer === 'no') {
		await close(d.db, id, 'no', `${rota} said no`, now);
		await audit(d.db, rota, 'requestNo', { id });
		return { ok: true, message: `Thanks. ${next} will ask someone else.` };
	}

	const s = await getService(d.db, r.serviceId);
	if (!s || s.date < today || specialOver(new Date(now), s)) {
		await close(d.db, id, 'expired', 'The service has passed', now);
		return { ok: false, message: CLOSED_WORDS.expired! };
	}
	if (s.slots[r.slot] !== '') {
		await close(d.db, id, 'taken', `Filled by ${s.slots[r.slot]}`, now);
		return { ok: false, message: CLOSED_WORDS.taken! };
	}
	if (slotsHeld(s.slots, rota).length) {
		await close(d.db, id, 'failed', `${rota} is already on another job that day`, now);
		return {
			ok: false,
			message: 'You already have a job that day, so the leaders will ask someone else.'
		};
	}

	if (
		r.suggestedBy &&
		isServing(await servingThen(d.db, s.date.slice(0, 10), [avPlace(s, r.slot)]), rota)
	) {
		await close(d.db, id, 'failed', `${rota} is already serving at that time`, now);
		return {
			ok: false,
			message: 'You are already serving at that time, so the leaders will ask someone else.'
		};
	}

	// Claim it, so a double tap or a second tab writes once.
	const claim = await d.db
		.prepare(
			`UPDATE slot_requests SET status = 'answering', answered_at = ? WHERE id = ? AND status = 'open'`
		)
		.bind(now, id)
		.run();
	if (!claim.meta.changes)
		return { ok: false, message: 'Your answer is being saved. Give it a moment.' };

	// A Photo or Video ask by a Creative lead goes to the Sheet under a Setup C10 name
	// (sheet-by.ts); the ask keeps who asked. AV asks are the asker's own name, as before.
	const by =
		// Neither may the volunteer who suggested them: a leader's name carries that one too.
		slotTeam(r.slot) === 'creative' || r.suggestedBy
			? ((await sheetByFor(d.db, r.askedBy)) ?? r.askedBy)
			: r.askedBy;
	const res = await callAction(d.sheet, {
		action: 'setSlot',
		by,
		id: r.serviceId,
		slot: r.slot,
		value: rota,
		expected: ''
	});
	await audit(d.db, rota, 'requestYes', { id, ok: res.ok, reason: res.ok ? null : res.reason });
	const day = longDate(s.date);
	if (res.ok) {
		await close(d.db, id, 'yes', `${rota} said yes`, now);
		// Saying yes to cover is also "I'll be there" for it. They held no other job that day
		// (checked above), so their slots are just this one.
		await storeConfirmation(d.db, rota, r.serviceId, r.slot);
		try {
			await d.refresh?.();
		} catch (e) {
			console.error('refresh after request yes failed', e);
		}
		return {
			ok: true,
			filled: true,
			message: `Thank you! You're on ${slotWords(r.slot, placeOn(s))} on ${day}.`
		};
	}
	if (res.reason === 'stale') {
		const who = typeof res.current === 'string' && res.current ? res.current : 'someone else';
		await close(d.db, id, 'taken', `Filled by ${who}`, now);
		return { ok: false, message: CLOSED_WORDS.taken! };
	}
	if (res.reason === 'forbidden' || res.reason === 'invalid' || res.reason === 'not_found') {
		await close(
			d.db,
			id,
			'failed',
			`${rota} said yes, but the rota did not take it (${res.reason})`,
			now
		);
		return {
			ok: false,
			message: `Thank you. We couldn't put you on the rota from here, so ${next} will do it.`
		};
	}
	// Busy or unreachable: let them try again.
	await d.db
		.prepare(
			`UPDATE slot_requests SET status = 'open', answered_at = NULL WHERE id = ? AND status = 'answering'`
		)
		.bind(id)
		.run();
	return { ok: false, message: refusalWords(res) };
}

// ---------- the overview ----------

export interface GapRequestInfo {
	/** Who gave this job up in the hub, and who they say has agreed. */
	decline: Decline | null;
	/** The ask now open, or the last one that closed. */
	latest: SlotRequest | null;
	/** People who said no, or did not answer, for this slot. */
	declined: string[];
}

/** Request and decline facts per open slot, keyed `serviceId:slot`. */
export function gapInfo(
	declines: Map<string, Decline>,
	requests: SlotRequest[]
): Map<string, GapRequestInfo> {
	const out = new Map<string, GapRequestInfo>();
	const get = (key: string) => {
		if (!out.has(key))
			out.set(key, { decline: declines.get(key) ?? null, latest: null, declined: [] });
		return out.get(key)!;
	};
	for (const key of declines.keys()) get(key);
	for (const r of requests) {
		const g = get(`${r.serviceId}:${r.slot}`);
		g.latest = r;
		if ((r.status === 'no' || r.status === 'expired') && !g.declined.includes(r.asked)) {
			g.declined.push(r.asked);
		}
	}
	return out;
}

// ---------- report ----------

export interface RequestStats {
	declines: number;
	sent: number;
	filled: number;
	saidNo: number;
	noAnswer: number;
	/** Median hours from the decline (or the first ask) to a yes; null with no fills. */
	medianHours: number | null;
}

/** Counts for /admin/report between two ISO times. Counts only, never names. */
export async function requestStats(
	db: D1Database,
	from: string,
	to: string
): Promise<RequestStats> {
	const [dec, reqs] = await Promise.all([
		db
			.prepare(`SELECT service_id, slot, at FROM declines WHERE at >= ? AND at < ?`)
			.bind(from, to)
			.all<{ service_id: string; slot: string; at: string }>(),
		db
			.prepare(`SELECT * FROM slot_requests WHERE asked_at >= ? AND asked_at < ?`)
			.bind(from, to)
			.all<RequestRow>()
	]);
	const rs = reqs.results.map(toRequest);
	const firstAsk = new Map<string, string>();
	for (const r of rs) {
		const k = `${r.serviceId}:${r.slot}`;
		if (!firstAsk.has(k) || r.askedAt < firstAsk.get(k)!) firstAsk.set(k, r.askedAt);
	}
	const declineAt = new Map<string, string>();
	for (const d of dec.results) {
		const k = `${d.service_id}:${d.slot}`;
		if (!declineAt.has(k) || d.at < declineAt.get(k)!) declineAt.set(k, d.at);
	}
	const hours: number[] = [];
	for (const r of rs) {
		if (r.status !== 'yes' || !r.answeredAt) continue;
		const k = `${r.serviceId}:${r.slot}`;
		const d = declineAt.get(k);
		const start = d && d <= r.askedAt ? d : firstAsk.get(k)!;
		hours.push((Date.parse(r.answeredAt) - Date.parse(start)) / 3_600_000);
	}
	hours.sort((a, b) => a - b);
	const mid = hours.length
		? hours.length % 2
			? hours[(hours.length - 1) / 2]
			: (hours[hours.length / 2 - 1] + hours[hours.length / 2]) / 2
		: null;
	return {
		// A team added in the hub settles its own (team-part.ts).
		declines: dec.results.filter((d) => !isTeamSeat(d.slot)).length,
		sent: rs.length,
		filled: rs.filter((r) => r.status === 'yes').length,
		saidNo: rs.filter((r) => r.status === 'no').length,
		noAnswer: rs.filter((r) => r.status === 'expired').length,
		medianHours: mid === null ? null : Math.round(mid * 10) / 10
	};
}

// ---------- loaders ----------

/** Sunday steps signed off per `rota:job`: who is furthest along goes first. */
export function sundayStepCounts(progress: { person: string; job: string; kind: string }[]) {
	const out = new Map<string, number>();
	for (const p of progress) {
		if (!isStepKind(p.kind) || !signedOff(p.kind)) continue;
		const key = `${p.person}:${p.job}`;
		out.set(key, (out.get(key) ?? 0) + 1);
	}
	return out;
}

export type CoverName = { name: string; beside: boolean };
/** serviceId -> slot -> who could cover, for each row this person has a job on. */
export type CoverMap = Record<string, Partial<Record<SlotKey, CoverName[]>>>;

/**
 * Who could cover each of this person's upcoming jobs (the overview's eight-week window),
 * for the "can't make it" form. Names only: no contact details reach a volunteer.
 */
export async function coverForPerson(
	db: D1Database,
	rota: string,
	today: string,
	weeks = 8,
	max = 4
): Promise<CoverMap> {
	const last = addDays(today, weeks * 7 - 1);
	const [services, people, training, progress, creativeRoles, then] = await Promise.all([
		servicesInRange(db, today, last),
		listPeople(db),
		listTraining(db),
		progressFor(db),
		creativeRoleRows(db),
		servingOver(db, today, last)
	]);
	const steps = sundayStepCounts(progress);
	const pool = new Set(creativeTeam(people, training, creativeRoles, today).rota);
	const out: CoverMap = {};
	for (const s of services) {
		if (!slotsHeld(s.slots, rota).length) continue;
		const cover = coverFor(services, people, training, s.id, rota, steps, 99, pool);
		out[s.id] = Object.fromEntries(
			Object.entries(cover).map(([k, cs]) => {
				// An AV pick is asked by the hub, so nobody who is serving then on another team.
				const busy =
					slotTeam(k as SlotKey) === 'av'
						? then(s.date.slice(0, 10), [avPlace(s, k as SlotKey)])
						: new Set<string>();
				return [
					k,
					cs!
						.filter((c) => !isServing(busy, c.name))
						.slice(0, max)
						.map((c) => ({ name: c.name, beside: c.beside }))
				];
			})
		);
	}
	return out;
}
