// "I'll be there": a volunteer's own yes for a Sunday they have a job on. App-owned in D1
// (table confirmations, migrations/0006); nothing goes to the Sheet and nobody is emailed.
//
// A yes only COUNTS while the slots stored with it equal the slots the person holds on that
// row now: if a coordinator moves them to another job they are "not yet" again.
import { placeOn } from '#lib/service-words.js';
import { jobName } from '#lib/catalog.js';
import { isFirstService, serviceKeyOf, serviceNamed } from '#lib/catalog.js';
import {
	NOT_NEEDED,
	SLOT_KEYS,
	isCreativeSlot,
	type LogKind,
	type Service,
	type SlotKey
} from '#lib/rota-types.js';
import { allSlots, isExtraSlot, slotKeyFor, trainingJobOf } from '#lib/slots.js';
import { JOBS, jobsOf, longDate, shortDate } from '#lib/team.js';
import { audit, getService } from './db.js';

export type ConfirmVia = 'app' | 'link';

/** After a row's id: a yes to the places of a team added in the hub (team-part.ts), never AV's. */
export const TEAM_PART = '#teams';

export interface ConfirmationRow {
	person: string;
	serviceId: string;
	/** Comma list of slot keys, sorted. */
	slots: string;
	at: string;
	via: ConfirmVia;
}

export type Outcome = { ok: true; message: string } | { ok: false; message: string };

/** The slot keys a person holds on a row, sorted, as stored with a confirmation. */
export function heldSlots(service: Pick<Service, 'slots'>, person: string): string {
	return jobsOf(service, person)
		.map((j) => j.slot)
		.sort()
		.join(',');
}

/** The one rule: a stored yes counts only while the person still holds exactly those jobs. */
export function isConfirmed(
	service: Pick<Service, 'slots'>,
	person: string,
	row: Pick<ConfirmationRow, 'slots'> | null | undefined
): boolean {
	if (!row || !person) return false;
	const held = heldSlots(service, person);
	return held !== '' && row.slots === held;
}

// ---------- reads and writes ----------

interface Raw {
	person: string;
	service_id: string;
	slots: string;
	at: string;
	via: string;
}

const toRow = (r: Raw): ConfirmationRow => ({
	person: r.person,
	serviceId: r.service_id,
	slots: r.slots,
	at: r.at,
	via: r.via === 'link' ? 'link' : 'app'
});

/** Every stored confirmation for these service rows (counting or not: use isConfirmed). */
export async function confirmationsFor(
	db: D1Database,
	serviceIds: string[]
): Promise<ConfirmationRow[]> {
	if (!serviceIds.length) return [];
	const { results } = await db
		.prepare(
			`SELECT person, service_id, slots, at, via FROM confirmations
			 WHERE service_id IN (SELECT value FROM json_each(?)) ORDER BY at`
		)
		.bind(JSON.stringify(serviceIds))
		.all<Raw>();
	return results.map(toRow);
}

/**
 * One person's stored confirmations for service rows dated `from` on: read beside their Sundays
 * instead of after them (one round trip less on every team page; docs/PERFORMANCE.md).
 */
export async function confirmationsOfFrom(
	db: D1Database,
	person: string,
	from: string
): Promise<ConfirmationRow[]> {
	const { results } = await db
		.prepare(
			`SELECT person, service_id, slots, at, via FROM confirmations
			 WHERE person = ? AND service_id IN (SELECT id FROM services WHERE date >= ?) ORDER BY at`
		)
		.bind(person, from)
		.all<Raw>();
	return results.map(toRow);
}

/** Every stored confirmation for service rows dated from `from` to `to` (inclusive). */
export async function confirmationsBetween(
	db: D1Database,
	from: string,
	to: string
): Promise<ConfirmationRow[]> {
	const { results } = await db
		.prepare(
			`SELECT person, service_id, slots, at, via FROM confirmations
			 WHERE service_id IN (SELECT id FROM services WHERE date >= ? AND date <= ?) ORDER BY at`
		)
		.bind(from, to)
		.all<Raw>();
	return results.map(toRow);
}

/** Say "I'll be there". Only for an upcoming row where the person holds a job and is not away. */
export async function confirm(
	db: D1Database,
	person: string,
	serviceId: string,
	today: string,
	via: ConfirmVia = 'app'
): Promise<Outcome> {
	const s = await getService(db, serviceId);
	if (!s) return { ok: false, message: 'That service is no longer on the rota.' };
	if (s.date < today) return { ok: false, message: 'That service has already happened.' };
	if (s.away.includes(person)) {
		return { ok: false, message: `You are marked away on ${longDate(s.date)}.` };
	}
	const slots = heldSlots(s, person);
	if (!slots) {
		return { ok: false, message: `You are not on a job on ${longDate(s.date)}.` };
	}
	await storeConfirmation(db, person, serviceId, slots, via);
	return { ok: true, message: `Thanks. You've said you'll be there on ${longDate(s.date)}.` };
}

/**
 * Store a yes for exactly these slots (comma list, sorted). confirm() checks the row first;
 * a Yes to a cover ask calls this directly with the slot it has just been given, because the
 * mirror may not show them in it until the next sync.
 */
export async function storeConfirmation(
	db: D1Database,
	person: string,
	serviceId: string,
	slots: string,
	via: ConfirmVia = 'app',
	/** The leader writing down a yes this person gave them (recorded-answers.ts). */
	recordedBy: string | null = null
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO confirmations (person, service_id, slots, at, via, recorded_by)
			 VALUES (?, ?, ?, ?, ?, ?)
			 ON CONFLICT (person, service_id) DO UPDATE
			 SET replaced = CASE WHEN excluded.recorded_by IS NULL THEN NULL
			       WHEN recorded_by IS NOT NULL THEN replaced
			       ELSE json_object('slots', slots, 'at', at, 'via', via) END,
			     slots = excluded.slots, at = excluded.at, via = excluded.via,
			     recorded_by = excluded.recorded_by`
		)
		.bind(person, serviceId, slots, new Date().toISOString(), via, recordedBy)
		.run();
	await audit(db, recordedBy ?? person, 'confirm', {
		id: serviceId,
		slots,
		via,
		...(recordedBy ? { recorded: true } : {})
	});
}

/** Take the yes back. Fine to call when there is nothing to remove. */
export async function unconfirm(
	db: D1Database,
	person: string,
	serviceId: string,
	recordedBy: string | null = null
): Promise<Outcome> {
	await db
		.prepare(`DELETE FROM confirmations WHERE person = ? AND service_id = ?`)
		.bind(person, serviceId)
		.run();
	await audit(db, recordedBy ?? person, 'unconfirm', {
		id: serviceId,
		...(recordedBy ? { recorded: true } : {})
	});
	return { ok: true, message: 'Undone. Say it again whenever you know.' };
}

/**
 * Undo of a yes a leader wrote down: the yes the person had given before it comes back as it was,
 * or none. False when there is no recorded one (they have answered themselves since).
 */
export async function unrecordYes(
	db: D1Database,
	i: { person: string; serviceId: string; by: string }
): Promise<boolean> {
	const back = await db
		.prepare(
			`UPDATE confirmations SET slots = json_extract(replaced, '$.slots'),
			   at = json_extract(replaced, '$.at'), via = json_extract(replaced, '$.via'),
			   recorded_by = NULL, replaced = NULL
			 WHERE person = ?1 AND service_id = ?2 AND recorded_by IS NOT NULL AND replaced IS NOT NULL`
		)
		.bind(i.person, i.serviceId)
		.run();
	const gone = back.meta.changes
		? back
		: await db
				.prepare(
					`DELETE FROM confirmations
					 WHERE person = ?1 AND service_id = ?2 AND recorded_by IS NOT NULL`
				)
				.bind(i.person, i.serviceId)
				.run();
	if (!gone.meta.changes) return false;
	await audit(db, i.by, 'unconfirm', { id: i.serviceId, recorded: true });
	return true;
}

// ---------- who cannot make it (the mirrored swap log) ----------

export interface SwapEntry {
	submitted?: string;
	name?: string;
	date?: string;
	freed?: string;
	note?: string;
}

/** A mirrored Change Log row. The live Swap Log's "Slots freed" column is only a count, so
 *  the Change Log is what says WHICH job someone freed: was = them, now = '', by = "<them> (app)". */
export interface ChangeEntry {
	when?: string;
	date?: string;
	job?: string;
	was?: string;
	now?: string;
	by?: string;
}

/**
 * The mirrored Swap Log, newest first, with the Change Log rows where someone freed their own
 * job folded in as entries that name the job (the two logs describe the same event).
 */
export async function swapEntries(db: D1Database, limit = 50): Promise<SwapEntry[]> {
	// Both logs in one read, each newest first and cut to `limit` on its own.
	const { results } = await db
		.prepare(
			`SELECT kind, data, pos FROM (SELECT kind, data, pos FROM logs WHERE kind = 'swaps' ORDER BY pos LIMIT ?1)
			 UNION ALL
			 SELECT kind, data, pos FROM (SELECT kind, data, pos FROM logs WHERE kind = 'changes' ORDER BY pos LIMIT ?1)`
		)
		.bind(limit)
		.all<{ kind: string; data: string; pos: number }>();
	results.sort((x, y) => x.pos - y.pos);
	const of = <T>(kind: LogKind) =>
		results.flatMap((r) => {
			if (r.kind !== kind) return [];
			try {
				return [JSON.parse(r.data) as T];
			} catch {
				return [];
			}
		});
	return [...selfFreed(of<ChangeEntry>('changes')), ...of<SwapEntry>('swaps')];
}

/** Change Log rows where a person emptied their own job, as swap entries naming that job. */
export function selfFreed(changes: ChangeEntry[]): SwapEntry[] {
	return changes.flatMap((c) => {
		const was = String(c.was ?? '').trim();
		const by = String(c.by ?? '')
			.replace(/\s*\(app\)\s*$/i, '')
			.trim();
		if (!was || String(c.now ?? '').trim() !== '' || by !== was) return [];
		return [{ submitted: c.when, name: was, date: c.date, freed: c.job }];
	});
}

const norm = (v: unknown) =>
	String(v ?? '')
		.toLowerCase()
		.replace(/\s+/g, ' ')
		.trim();

/** Does a swap entry's date mean this service date? Accepts yyyy-MM-dd (or an ISO stamp), or
 *  the Sheet's own words ("Sunday, November 29" / "Nov 29"). */
export function swapDateMatches(entryDate: unknown, serviceDate: string): boolean {
	const raw = String(entryDate ?? '').trim();
	if (!raw) return false;
	if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10) === serviceDate;
	const d = norm(raw);
	const words = [norm(longDate(serviceDate)), norm(shortDate(serviceDate))];
	const year = serviceDate.slice(0, 4);
	return words.some((w) => d === w || d.includes(w)) && (!/\b\d{4}\b/.test(d) || d.includes(year));
}

/**
 * Which slots a swap entry's `freed` text names. The fixture and the form write it as job
 * words ("Contemporary Sound", several joined by commas or "and"); the Sheet can also hold a
 * bare count. A part with both a service word and a job word names that one slot; a job word
 * alone names that job in both services. Anything else names nothing (the slot just stays
 * "needed").
 */
export function freedSlots(freed: unknown): SlotKey[] {
	const text = norm(freed);
	if (!text || /^\d+$/.test(text)) return [];
	const out = new Set<SlotKey>();
	for (const part of text.split(/,|;|\band\b|&|\+|\//)) {
		const p = part.trim();
		if (!p) continue;
		const byService = serviceNamed(p);
		// An added service's name first: "Early Traditional" is not "Traditional".
		const added = byService && !isFirstService(byService) ? byService : null;
		const svc =
			added ??
			(/\btrad(itional)?\b/.test(p)
				? 'Traditional'
				: /\bcont(emp(orary)?)?\b/.test(p)
					? 'Contemporary'
					: byService);
		for (const k of SLOT_KEYS) {
			const j = JOBS[k];
			const role = j.role === 'ProPresenter' ? /\b(pro ?presenter|pp|pro)\b/ : null;
			const hit = role
				? role.test(p)
				: new RegExp(`\\b${j.role.toLowerCase()}\\b`).test(p) ||
					(j.role === 'Stream' && /\blive ?stream\b/.test(p));
			const named = jobName(j.role).toLowerCase();
			const byName = named !== j.role.toLowerCase() && p.includes(named);
			if (!hit && !byName) continue;
			if (!svc || svc === j.service || j.service === 'Both services') out.add(k);
			// The same job at an added service is its own seat.
			else if (added) out.add(slotKeyFor(serviceKeyOf(added), trainingJobOf(k)));
		}
	}
	return [...out];
}

// ---------- per-slot status ----------

export type SlotStatus = 'confirmed' | 'not-yet' | 'cant';

export interface SlotState {
	status: SlotStatus;
	/** Who: the person holding the job, or who cannot make it for an open slot. */
	who: string;
}

/**
 * Status of every job slot on a row that needs one. Filled: confirmed or not yet. Open ('')
 * and freed by a swap entry for this date: cant (who cannot make it). Open otherwise, not
 * needed, standby and learning: no entry.
 */
export function slotStates(
	service: Service,
	confirmations: Pick<ConfirmationRow, 'person' | 'serviceId' | 'slots'>[],
	swaps: SwapEntry[]
): Partial<Record<SlotKey, SlotState>> {
	const mine = new Map(
		confirmations.filter((c) => c.serviceId === service.id).map((c) => [c.person, c])
	);
	const out: Partial<Record<SlotKey, SlotState>> = {};
	const open: SlotKey[] = [];
	for (const k of allSlots(service.slots)) {
		const v = service.slots[k];
		// Photo and Video: absent (the Sheet has no column) or not needed, nothing to show.
		if (v === undefined || v === NOT_NEEDED) continue;
		if (v !== '') {
			out[k] = { status: isConfirmed(service, v, mine.get(v)) ? 'confirmed' : 'not-yet', who: v };
			continue;
		}
		// Open: the newest matching entry that freed this slot (the log is newest first).
		const e = swaps.find(
			(s) => swapDateMatches(s.date, service.date) && freedSlots(s.freed).includes(k)
		);
		if (e?.name) out[k] = { status: 'cant', who: e.name };
		// An empty Photo or Video is nobody doing it, never an open job. The Swap Log's old rows
		// only ever knew the fixed jobs, so an extra seat is never put down to one of them.
		else if (!isCreativeSlot(k) && !isExtraSlot(k)) open.push(k);
	}
	// The swap form's own rows only count the jobs freed. When exactly one person on this row
	// is away and in the Swap Log for the day, the open jobs nobody else explains are theirs.
	if (open.length) {
		const away = [
			...new Set(
				swaps
					.filter((s) => swapDateMatches(s.date, service.date) && !freedSlots(s.freed).length)
					.map((s) => String(s.name ?? '').trim())
					.filter((n) => n && service.away.includes(n))
			)
		];
		if (away.length === 1) for (const k of open) out[k] = { status: 'cant', who: away[0] };
	}
	return out;
}

// ---------- the coordinator's "who has confirmed" figures ----------

/** For one service day (all its rows): people by status, once each, with their job slots. */
export interface DayConfirmation {
	confirmed: { person: string; slots: SlotKey[] }[];
	notYet: { person: string; slots: SlotKey[] }[];
	/** `place`: a special service's own name; its places sit on the usual seats. */
	cant: { person: string; slot: SlotKey; place?: string }[];
}

export function dayConfirmation(
	rows: Service[],
	confirmations: Pick<ConfirmationRow, 'person' | 'serviceId' | 'slots'>[],
	swaps: SwapEntry[]
): DayConfirmation {
	const out: DayConfirmation = { confirmed: [], notYet: [], cant: [] };
	for (const s of rows) {
		const states = slotStates(s, confirmations, swaps);
		const people = new Map<string, { slots: SlotKey[]; status: SlotStatus }>();
		for (const k of allSlots(s.slots, s.date)) {
			const st = states[k];
			if (!st) continue;
			if (st.status === 'cant') {
				out.cant.push({ person: st.who, slot: k, place: placeOn(s) });
				continue;
			}
			const cur = people.get(st.who) ?? { slots: [], status: st.status };
			cur.slots.push(k);
			people.set(st.who, cur);
		}
		for (const [person, { slots, status }] of people) {
			(status === 'confirmed' ? out.confirmed : out.notYet).push({ person, slots });
		}
	}
	return out;
}
