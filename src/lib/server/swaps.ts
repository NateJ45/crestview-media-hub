// Volunteer swaps in D1 (docs/REFERENCE.md "Swaps"): offer, accept or decline, then a coordinator approves.
// Nothing changes on the rota until the approval, which writes the Sheet through two setSlot
// calls, each with `expected` set to the current holder, `by` = the coordinator. If either is
// refused neither is left applied. App-owned tables, nothing deleted, nobody emailed. The person
// acting is always the signed-in rota name, never a form field. The rules are in #lib/swaps.js.
import { isDesk } from '#lib/team-pick.js';
import type { Service, Setup, SlotKey } from '#lib/rota-types.js';
import { isSlotKey, slotsHeld } from '#lib/slots.js';
import { slotTeam } from '#lib/rota-teams.js';
import type { LeaderTeam } from '#lib/capabilities.js';
import {
	TRADE_PROBLEM_WORDS,
	partners,
	tradeProblem,
	type RotaFacts,
	type Seat,
	type SwapStatus
} from '#lib/swaps.js';
import { rowState } from '#lib/service-day.js';
import { churchTimeToUtc } from '#lib/service-status.js';
import { SLOT_INFO, serviceWords } from '#lib/admin-info.js';
import { longDate, shortDate } from '#lib/team.js';
import type { EditDeps } from './admin-actions.js';
import { callAction } from './sheet.js';
import { unconfirm } from './confirmations.js';
import { placeOn } from '#lib/service-words.js';
import { addDays, audit, getMeta, listPeople, listTraining, servicesInRange } from './db.js';
import { besideSweep } from './sweep.js';
import { oncePerRequest } from './timing';

/** How far ahead jobs can be traded. */
export const SWAP_WEEKS = 12;
/** An offer nobody answers lapses after this long, or when its Sunday arrives. */
export const SWAP_DAYS = 7;
/** An approval stuck this long means the Worker died mid-write: someone checks the Sheet. */
const CLAIM_MS = 5 * 60_000;

export interface Swap {
	id: string;
	person: string;
	serviceId: string;
	slot: SlotKey;
	asked: string;
	taker: string;
	wantServiceId: string;
	wantSlot: SlotKey | '';
	status: SwapStatus;
	createdAt: string;
	expiresAt: string;
	agreedAt: string | null;
	decidedAt: string | null;
	decidedBy: string;
	outcome: string;
}

interface Row {
	id: string;
	person: string;
	service_id: string;
	slot: string;
	asked: string;
	taker: string;
	want_service_id: string;
	want_slot: string;
	status: string;
	created_at: string;
	expires_at: string;
	agreed_at: string | null;
	decided_at: string | null;
	decided_by: string;
	outcome: string;
}

const toSwap = (r: Row): Swap => ({
	id: r.id,
	person: r.person,
	serviceId: r.service_id,
	slot: r.slot as SlotKey,
	asked: r.asked,
	taker: r.taker,
	wantServiceId: r.want_service_id,
	wantSlot: r.want_slot as SlotKey | '',
	status: r.status as SwapStatus,
	createdAt: r.created_at,
	expiresAt: r.expires_at,
	agreedAt: r.agreed_at,
	decidedAt: r.decided_at,
	decidedBy: r.decided_by,
	outcome: r.outcome
});

export type Outcome = { ok: boolean; message: string };
const yes = (message: string): Outcome => ({ ok: true, message });
const no = (message: string): Outcome => ({ ok: false, message });

/** The rota as swaps read it: the rows from today, with "already over" by the church clock. */
export async function swapFacts(
	db: D1Database,
	today: string,
	now = new Date()
): Promise<RotaFacts & { setup: Setup | null }> {
	const [rows, people, training, meta] = await Promise.all([
		servicesInRange(db, today, addDays(today, SWAP_WEEKS * 7)),
		listPeople(db),
		listTraining(db),
		getMeta(db)
	]);
	const setup = meta?.setup ?? null;
	return {
		rows,
		people,
		training,
		setup,
		over: (row, person) => rowState(now, row, setup, person) === 'over'
	};
}

/** The team whose leaders settle this swap (its jobs are always one team's: swaps.ts). */
export async function swapTeamOf(db: D1Database, id: string): Promise<LeaderTeam | null> {
	const s = await getSwap(db, id);
	const team = s && slotTeam(s.slot);
	return isDesk(team) ? team : null;
}

export async function getSwap(db: D1Database, id: string): Promise<Swap | null> {
	const r = await db.prepare(`SELECT * FROM swaps WHERE id = ?`).bind(id).first<Row>();
	return r ? toSwap(r) : null;
}

/** Close offers whose time has passed, and flag an approval that never finished. */
export async function expireSwaps(db: D1Database, now = new Date()): Promise<boolean> {
	// Several loaders of one page call this; one sweep a request is enough (docs/PERFORMANCE.md).
	return oncePerRequest('expireSwaps', () => sweepSwaps(db, now));
}

/** True when it wrote something. */
async function sweepSwaps(db: D1Database, now: Date): Promise<boolean> {
	const iso = now.toISOString();
	const stuck = new Date(now.getTime() - CLAIM_MS).toISOString();
	// Usually nothing is due: a plain read first, so the bell and the Needs you count (which call
	// this on every frame load) do not write, and a write would empty the request's read cache
	// (docs/PERFORMANCE.md "The frame load, 2026-12-10").
	const due = await db
		.prepare(
			`SELECT 1 AS d FROM swaps
			 WHERE (status IN ('open', 'agreed') AND expires_at <= ?1)
			    OR (status = 'approving' AND decided_at <= ?2)
			 LIMIT 1`
		)
		.bind(iso, stuck)
		.first();
	if (!due) return false;
	await db.batch([
		db
			.prepare(
				`UPDATE swaps SET status = 'expired', decided_at = ?1, outcome = 'Nobody settled it in time.'
				 WHERE status IN ('open', 'agreed') AND expires_at <= ?1`
			)
			.bind(iso),
		db
			.prepare(
				`UPDATE swaps SET status = 'half', decided_at = ?1,
				 outcome = 'The approval did not finish. Check both Sundays in the Schedule.'
				 WHERE status = 'approving' AND decided_at <= ?2`
			)
			.bind(iso, stuck)
	]);
	return true;
}

async function listWhere(db: D1Database, where: string, ...args: string[]): Promise<Swap[]> {
	const { results } = await db
		.prepare(`SELECT * FROM swaps WHERE ${where} ORDER BY created_at DESC, id`)
		.bind(...args)
		.all<Row>();
	return results.map(toSwap);
}

/** Every swap this person is part of: theirs, asked of them, or taken by them. */
export async function swapsOf(db: D1Database, rota: string, since: string): Promise<Swap[]> {
	return listWhere(
		db,
		`(person = ?1 OR asked = ?1 OR taker = ?1)
		 AND (status IN ('open', 'agreed', 'approving') OR decided_at >= ?2)`,
		rota,
		since
	);
}

/** Is this job already part of a live swap, on either side? */
async function tied(
	db: D1Database,
	serviceId: string,
	slot: string,
	except = ''
): Promise<boolean> {
	const r = await db
		.prepare(
			`SELECT 1 AS hit FROM swaps WHERE id <> ?3 AND (
				(status IN ('open', 'agreed', 'approving') AND service_id = ?1 AND slot = ?2)
				OR (status IN ('agreed', 'approving') AND want_service_id = ?1 AND want_slot = ?2))
			 LIMIT 1`
		)
		.bind(serviceId, slot, except)
		.first<{ hit: number }>();
	return !!r;
}

/**
 * The start of the earliest day in `dates` (7:00 church time). An offer made or agreed on the
 * morning of that day is already past it, so it holds until the day's end instead of lapsing the
 * moment it is made (the service itself is guarded by "already happened").
 */
function firstDayCutoff(now: Date, dates: string[]): Date | null {
	const first = [...dates].sort()[0]?.slice(0, 10);
	if (!first) return null;
	const start = churchTimeToUtc(first, '07:00');
	if (start && start.getTime() > now.getTime()) return start;
	return churchTimeToUtc(first, '23:59') ?? start;
}

/** When an offer lapses: a week on, or the start of the earliest Sunday in it. */
export function expiryFor(now: Date, dates: string[]): string {
	const week = now.getTime() + SWAP_DAYS * 86_400_000;
	const sunday = firstDayCutoff(now, dates);
	return new Date(Math.min(week, sunday?.getTime() ?? week)).toISOString();
}

export interface OfferInput {
	serviceId: string;
	slot: string;
	/** '' = open to everyone trained. */
	asked?: string;
	wantServiceId?: string;
	wantSlot?: string;
}

export async function offerSwap(
	db: D1Database,
	rota: string,
	input: OfferInput,
	today: string,
	now = new Date()
): Promise<Outcome> {
	await expireSwaps(db, now);
	const facts = await swapFacts(db, today, now);
	const row = facts.rows.find((r) => r.id === input.serviceId);
	const slot = input.slot;
	if (!row || !isSlotKey(slot) || row.slots[slot] !== rota)
		return no('That job is not yours on the rota any more.');
	if (facts.over!(row, rota)) return no('That service has already happened.');
	if (await tied(db, row.id, slot)) return no('That job is already offered for a swap.');
	const give: Seat = { person: rota, serviceId: row.id, slot };
	const asked = (input.asked ?? '').trim();
	let wantServiceId = '';
	let wantSlot = '';
	const dates = [row.date];
	if (asked) {
		wantServiceId = input.wantServiceId ?? '';
		wantSlot = input.wantSlot ?? '';
		if (!isSlotKey(wantSlot)) return no('Pick which of their Sundays to trade for.');
		const problem = tradeProblem(facts, give, {
			person: asked,
			serviceId: wantServiceId,
			slot: wantSlot
		});
		if (problem) return no(TRADE_PROBLEM_WORDS[problem]);
		if (await tied(db, wantServiceId, wantSlot))
			return no('Their job is already part of another swap.');
		dates.push(facts.rows.find((r) => r.id === wantServiceId)!.date);
	} else if (!partners(facts, give).some((p) => p.seats.length)) {
		return no('Nobody has a Sunday they could trade for it just now.');
	}
	try {
		await db
			.prepare(
				`INSERT INTO swaps (id, person, service_id, slot, asked, want_service_id, want_slot,
				 status, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
			)
			.bind(
				crypto.randomUUID(),
				rota,
				row.id,
				slot,
				asked,
				wantServiceId,
				wantSlot,
				now.toISOString(),
				expiryFor(now, dates)
			)
			.run();
	} catch (e) {
		if (String(e).includes('UNIQUE')) return no('That job is already offered for a swap.');
		throw e;
	}
	await audit(db, rota, 'swap:offer', { id: row.id, slot, asked: asked || 'anyone trained' });
	return yes(
		asked
			? `Asked ${asked}. Nothing changes until they accept and a leader approves.`
			: 'Posted to everyone trained. Nothing changes until someone accepts and a leader approves.'
	);
}

/** Close a swap that is still in `from`; false when someone got there first. */
async function close(
	db: D1Database,
	id: string,
	from: SwapStatus,
	status: SwapStatus,
	by: string,
	outcome: string,
	now: Date
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE swaps SET status = ?, decided_at = ?, decided_by = ?, outcome = ?
			 WHERE id = ? AND status = ?`
		)
		.bind(status, now.toISOString(), by, outcome, id, from)
		.run();
	return !!r.meta.changes;
}

const GONE = 'That swap has already been settled.';

export async function withdrawSwap(
	db: D1Database,
	rota: string,
	id: string,
	now = new Date()
): Promise<Outcome> {
	const s = await getSwap(db, id);
	// Either side may step back until the coordinator has approved it.
	if (!s || (s.person !== rota && s.taker !== rota)) return no(GONE);
	if (s.status !== 'open' && s.status !== 'agreed') return no(GONE);
	const ok = await close(db, id, s.status, 'withdrawn', rota, `${rota} took it back.`, now);
	if (!ok) return no(GONE);
	await audit(db, rota, 'swap:withdraw', { swap: id });
	return yes('Taken back. The rota is as it was.');
}

/** "No thanks": ends an ask made to you, or stops an open offer asking you. */
export async function declineSwap(
	db: D1Database,
	rota: string,
	id: string,
	now = new Date()
): Promise<Outcome> {
	const s = await getSwap(db, id);
	if (!s || s.status !== 'open' || s.person === rota) return no(GONE);
	if (s.asked) {
		if (s.asked !== rota) return no(GONE);
		const ok = await close(db, id, 'open', 'declined', rota, `${rota} could not swap.`, now);
		if (!ok) return no(GONE);
	} else {
		await db
			.prepare(
				`INSERT INTO swap_passes (swap_id, person, at) VALUES (?, ?, ?)
				 ON CONFLICT (swap_id, person) DO NOTHING`
			)
			.bind(id, rota, now.toISOString())
			.run();
	}
	await audit(db, rota, 'swap:decline', { swap: id });
	return yes('Thanks for answering. Nothing changes.');
}

export async function acceptSwap(
	db: D1Database,
	rota: string,
	id: string,
	/** For an offer open to everyone: which of your jobs you give back. */
	pick: { wantServiceId?: string; wantSlot?: string },
	today: string,
	now = new Date()
): Promise<Outcome> {
	await expireSwaps(db, now);
	const s = await getSwap(db, id);
	if (!s || s.status !== 'open' || s.person === rota) return no(GONE);
	if (s.asked && s.asked !== rota) return no(GONE);
	const wantServiceId = s.asked ? s.wantServiceId : (pick.wantServiceId ?? '');
	const wantSlot = s.asked ? s.wantSlot : (pick.wantSlot ?? '');
	if (!isSlotKey(wantSlot)) return no('Pick which of your Sundays to trade.');
	const facts = await swapFacts(db, today, now);
	const problem = tradeProblem(
		facts,
		{ person: s.person, serviceId: s.serviceId, slot: s.slot },
		{ person: rota, serviceId: wantServiceId, slot: wantSlot }
	);
	if (problem) return no(TRADE_PROBLEM_WORDS[problem]);
	if (await tied(db, wantServiceId, wantSlot, id))
		return no('That job is already part of another swap.');
	const dates = facts.rows
		.filter((r) => r.id === s.serviceId || r.id === wantServiceId)
		.map((r) => r.date);
	let changed = 0;
	try {
		const r = await db
			.prepare(
				`UPDATE swaps SET status = 'agreed', taker = ?, want_service_id = ?, want_slot = ?,
				 agreed_at = ?, expires_at = ? WHERE id = ? AND status = 'open'`
			)
			.bind(
				rota,
				wantServiceId,
				wantSlot,
				now.toISOString(),
				// Waiting on a coordinator now: until the first Sunday in it.
				(firstDayCutoff(now, dates) ?? now).toISOString(),
				id
			)
			.run();
		changed = r.meta.changes ?? 0;
	} catch (e) {
		if (String(e).includes('UNIQUE')) return no('That job is already part of another swap.');
		throw e;
	}
	if (!changed) return no(GONE);
	await audit(db, rota, 'swap:accept', { swap: id });
	return yes('Agreed. A leader approves it before the rota changes.');
}

/** "Contemporary Sound", or just "Photo" for a job that covers both services. */
export function jobName(slot: SlotKey, place?: string): string {
	const { job, service } = SLOT_INFO[slot];
	if (place) return `${place} ${job}`;
	return service === 'Both services' ? job : `${serviceWords(service)} ${job}`;
}

/** The special service's own name for each side of a swap, when that row is a special service. */
export interface SwapPlaces {
	have?: string;
	want?: string;
}

/** "Sam and Pat agreed to swap Sound, Dec 6 and Dec 20." */
export function swapSentence(
	s: Pick<Swap, 'person' | 'taker' | 'asked' | 'serviceId' | 'slot' | 'wantServiceId' | 'wantSlot'>,
	places: SwapPlaces = {}
): string {
	const other = s.taker || s.asked;
	const a = shortDate(s.serviceId);
	const b = s.wantServiceId ? shortDate(s.wantServiceId) : '';
	const job = jobName(s.slot, places.have);
	if (!s.wantSlot || !other) return `${s.person} offered to swap ${job}, ${a}`;
	const theirs = jobName(s.wantSlot, places.want);
	return job === theirs
		? `${s.person} and ${other} agreed to swap ${job}, ${a} and ${b}`
		: `${s.person} and ${other} agreed to swap ${job}, ${a} for ${theirs}, ${b}`;
}

export interface AdminSwap extends Swap {
	title: string;
	/** What approving writes, a line for each Sunday. */
	moves: { date: string; job: string; from: string; to: string }[];
	/** Why it can no longer be approved, '' when it can. */
	problem: string;
}

const seatsOf = (s: Swap): [Seat, Seat] => [
	{ person: s.person, serviceId: s.serviceId, slot: s.slot },
	{ person: s.taker, serviceId: s.wantServiceId, slot: s.wantSlot as SlotKey }
];

/** Agreed swaps waiting on a coordinator, and any that only half reached the Sheet. */
export async function swapsForAdmin(
	db: D1Database,
	today: string,
	now = new Date(),
	/** The Leaders desk: its own team's swaps only (Photo and Video on Creative). */
	team: LeaderTeam = 'av'
): Promise<AdminSwap[]> {
	const list = (
		await besideSweep(
			() => expireSwaps(db, now),
			() =>
				listWhere(
					db,
					`status = 'agreed' OR (status = 'half' AND decided_at >= ?1)`,
					new Date(now.getTime() - 14 * 86_400_000).toISOString()
				)
		)
	).filter((s) => slotTeam(s.slot) === team);
	if (!list.length) return [];
	const facts = await swapFacts(db, today, now);
	return list.map((s) => {
		const [a, b] = seatsOf(s);
		const places = {
			have: placeOn(facts.rows.find((r) => r.id === s.serviceId)),
			want: placeOn(facts.rows.find((r) => r.id === s.wantServiceId))
		};
		const problem = s.status === 'agreed' ? tradeProblem(facts, a, b) : null;
		return {
			...s,
			title: swapSentence(s, places),
			moves: [
				{
					date: longDate(s.serviceId),
					job: jobName(s.slot, places.have),
					from: s.person,
					to: s.taker
				},
				{
					date: longDate(s.wantServiceId),
					job: jobName(s.wantSlot as SlotKey, places.want),
					from: s.taker,
					to: s.person
				}
			],
			problem: problem ? TRADE_PROBLEM_WORDS[problem] : s.status === 'half' ? s.outcome : ''
		};
	});
}

export async function refuseSwap(
	db: D1Database,
	by: string,
	id: string,
	now = new Date()
): Promise<Outcome> {
	const ok = await close(db, id, 'agreed', 'refused', by, 'A leader kept the rota as it was.', now);
	if (!ok) return no(GONE);
	await audit(db, by, 'swap:refuse', { swap: id });
	return yes('Left as it was. Both of them can see that.');
}

/** How long "Bring it back" works after "Keep as it is". */
export const REOPEN_WINDOW_MS = 2 * 60_000;

/**
 * "Bring it back": undo a "Keep as it is" by the same leader, for two minutes, while the swap
 * has not lapsed. One guarded write (still `refused`, decided by this person, decided inside the
 * window, not expired), so a second press or a slow one changes nothing. D1 only: the Sheet was
 * never touched by the refusal.
 */
export async function reopenSwap(
	db: D1Database,
	by: string,
	id: string,
	now = new Date()
): Promise<Outcome> {
	const iso = now.toISOString();
	const since = new Date(now.getTime() - REOPEN_WINDOW_MS).toISOString();
	const r = await db
		.prepare(
			`UPDATE swaps SET status = 'agreed', decided_at = NULL, decided_by = '', outcome = ''
			 WHERE id = ?1 AND status = 'refused' AND decided_by = ?2 AND decided_at >= ?3
			   AND expires_at > ?4`
		)
		.bind(id, by, since, iso)
		.run();
	if (!r.meta.changes) return no('It is too late to bring that one back.');
	await audit(db, by, 'swap:reopen', { swap: id });
	return yes('Back in the list, waiting for an answer.');
}

interface Write {
	id: string;
	slot: SlotKey;
	value: string;
	expected: string;
}

/**
 * Both halves of an approved swap. The Sheet has no two-cell action, so this is guarded: each
 * write expects the current holder; if the second is refused (or a call never answered) whatever
 * went through is put back, again expecting what we wrote.
 */
export async function writeBoth(
	deps: EditDeps,
	by: string,
	writes: [Write, Write]
): Promise<{ result: 'done' } | { result: 'none'; reason: string } | { result: 'half' }> {
	const send = (w: Write) =>
		callAction(deps.env, { action: 'setSlot', by: deps.sheetBy ?? by, ...w });
	const tried: Write[] = [];
	let reason = '';
	for (const w of writes) {
		const r = await send(w);
		if (r.ok) {
			tried.push(w);
			continue;
		}
		reason = r.reason;
		// No answer: it may still have been written, so it is put back too.
		if (r.reason === 'unreachable' || r.reason === 'error') tried.push(w);
		break;
	}
	if (!reason) return { result: 'done' };
	let restored = true;
	for (const w of tried.reverse()) {
		const back = await send({ ...w, value: w.expected, expected: w.value });
		// "stale, and it already says the old holder" means it was never written.
		if (!back.ok && !(back.reason === 'stale' && String(back.current ?? '') === w.expected))
			restored = false;
	}
	return restored ? { result: 'none', reason } : { result: 'half' };
}

export async function approveSwap(
	deps: EditDeps,
	by: string,
	id: string,
	today: string,
	now = new Date()
): Promise<Outcome> {
	const db = deps.db;
	await expireSwaps(db, now);
	// Claim it, so two coordinators (or two taps) cannot both write.
	const claim = await db
		.prepare(
			`UPDATE swaps SET status = 'approving', decided_at = ?, decided_by = ?
			 WHERE id = ? AND status = 'agreed'`
		)
		.bind(now.toISOString(), by, id)
		.run();
	if (!claim.meta.changes) return no(GONE);
	const s = (await getSwap(db, id))!;
	const [a, b] = seatsOf(s);
	const facts = await swapFacts(db, today, now);
	const settle = (status: SwapStatus, outcome: string) =>
		close(db, id, 'approving', status, by, outcome, now);

	const problem = tradeProblem(facts, a, b);
	if (problem) {
		await settle('stale', TRADE_PROBLEM_WORDS[problem]);
		await audit(db, by, 'swap:stale', { swap: id, problem });
		return no(
			`${TRADE_PROBLEM_WORDS[problem]} Nothing was changed, and both of them can see that.`
		);
	}

	const wrote = await writeBoth(deps, by, [
		{ id: a.serviceId, slot: a.slot, value: b.person, expected: a.person },
		{ id: b.serviceId, slot: b.slot, value: a.person, expected: b.person }
	]);
	const refresh = async () => {
		try {
			await deps.refresh?.();
		} catch (e) {
			console.error('refresh after swap failed', e);
		}
	};

	if (wrote.result === 'half') {
		await settle('half', 'Only part of this was saved. Check both Sundays in the Schedule.');
		await audit(db, by, 'swap:half', { swap: id });
		await refresh();
		return no(
			'Only part of this was saved and it could not be put back. Check both Sundays in the Schedule.'
		);
	}
	if (wrote.result === 'none') {
		await audit(db, by, 'swap:not-applied', { swap: id, reason: wrote.reason });
		if (wrote.reason === 'stale' || wrote.reason === 'not_found' || wrote.reason === 'invalid') {
			await settle('stale', 'The rota changed before it could be saved.');
			await refresh();
			return no('The rota had changed, so neither job was moved. Both of them can see that.');
		}
		// Busy or unreachable: nothing changed, so it can be tried again.
		await db
			.prepare(
				`UPDATE swaps SET status = 'agreed', decided_at = NULL, decided_by = ''
				 WHERE id = ? AND status = 'approving'`
			)
			.bind(id)
			.run();
		return no(
			wrote.reason === 'forbidden'
				? 'The rota did not allow it, so nothing was changed.'
				: 'The rota could not be saved just now, so nothing was changed. Please try again.'
		);
	}

	await settle('done', 'Approved. The rota is updated.');
	// Both said yes to a different job, so both are asked again.
	for (const person of [a.person, b.person])
		for (const serviceId of new Set([a.serviceId, b.serviceId]))
			await unconfirm(db, person, serviceId);
	await audit(db, by, 'swap:approve', { swap: id });
	await refresh();
	return yes(`Swapped. ${a.person} and ${b.person} are asked to say they'll be there again.`);
}

/** Open offers this person could take (asked of them, or open and they have something to give). */
export async function offersFor(
	db: D1Database,
	rota: string,
	today: string,
	now = new Date()
): Promise<{ swap: Swap; seats: { serviceId: string; date: string; slot: SlotKey }[] }[]> {
	const open = await besideSweep(
		() => expireSwaps(db, now),
		() =>
			listWhere(
				db,
				`status = 'open' AND person <> ?1 AND (asked = ?1 OR asked = '')
				 AND id NOT IN (SELECT swap_id FROM swap_passes WHERE person = ?1)`,
				rota
			)
	);
	if (!open.length) return [];
	const facts = await swapFacts(db, today, now);
	return open.flatMap((swap) => {
		const give: Seat = { person: swap.person, serviceId: swap.serviceId, slot: swap.slot };
		const seats = swap.asked
			? [
					{
						serviceId: swap.wantServiceId,
						date: swap.wantServiceId.slice(0, 10),
						slot: swap.wantSlot as SlotKey
					}
				].filter((w) => !tradeProblem(facts, give, { person: rota, ...w }))
			: (partners(facts, give).find((p) => p.name === rota)?.seats ?? []);
		return seats.length ? [{ swap, seats }] : [];
	});
}

/** The row for a swap page: your jobs on it, who could take each, and what is already offered. */
export async function swapPage(
	db: D1Database,
	rota: string,
	serviceId: string,
	today: string,
	now = new Date()
) {
	await expireSwaps(db, now);
	const facts = await swapFacts(db, today, now);
	const row: Service | undefined = facts.rows.find((r) => r.id === serviceId);
	const mine = row && !facts.over!(row, rota) ? slotsHeld(row.slots, rota, row.date) : [];
	const jobs = [];
	for (const slot of mine) {
		jobs.push({
			slot,
			words: jobName(slot),
			offered: await tied(db, row!.id, slot),
			partners: partners(facts, { person: rota, serviceId: row!.id, slot })
		});
	}
	return { row: row ?? null, jobs };
}
