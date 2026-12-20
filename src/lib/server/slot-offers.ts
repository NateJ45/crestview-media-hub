// "Open jobs you're trained for" on My Sundays, and taking one.
//
// A volunteer sees open slots (value '') in the next eight weeks on days they are not already
// on and not away, only for jobs their Training row says Trained. "I'll do it" puts them on it
// at once, with no leader's approval: setSlot with expected '' (callAction), so a place filled
// meanwhile is refused, never overwritten. "Undo" (giveBack) empties it again, only for the
// person who took it and only for UNDO_MINUTES. Nobody is emailed by any of this.
//
// Offers (slot_offers, migration 0026) were how this worked before 2026-12-14. No new ones are
// made; old open ones still reach the leaders' queue and `acceptOffer` still puts the person in.
import { placeOn } from '#lib/service-words.js';
import type { SlotKey } from '#lib/rota-types.js';
import { specialOver } from '#lib/service-day.js';
import { isSlotKey, serviceSlots, slotsHeld, slotTeam } from '#lib/slots.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { longDate, type JobService, type JobTone } from '#lib/team.js';
import { fillOpenSlot, type EditDeps } from './admin-actions.js';
import { SLOT_TRAINING } from './admin-fill.js';
import {
	addDays,
	audit,
	getMeta,
	getService,
	listChecklists,
	listPeople,
	listTraining,
	servicesInRange
} from './db.js';
import { heldSlots, storeConfirmation, unconfirm } from './confirmations.js';
import { toCard } from './team-sundays.js';
import { trainingRow } from './training-paths.js';
import { callAction } from './sheet.js';
import { sheetByFor } from './sheet-by.js';
import { refusalWords, type Deps } from './team-actions.js';

export const OFFER_WEEKS = 8;
/** How long after taking a place "Undo" still empties it. */
export const UNDO_MINUTES = 10;

export type OfferStatus = 'open' | 'accepted' | 'withdrawn' | 'stale';

export interface SlotOffer {
	id: string;
	serviceId: string;
	slot: SlotKey;
	person: string;
	createdAt: string;
	status: OfferStatus;
	decidedAt: string | null;
	decidedBy: string;
}

interface Row {
	id: string;
	service_id: string;
	slot: string;
	person: string;
	created_at: string;
	status: string;
	decided_at: string | null;
	decided_by: string;
}

const toOffer = (r: Row): SlotOffer => ({
	id: r.id,
	serviceId: r.service_id,
	slot: r.slot as SlotKey,
	person: r.person,
	createdAt: r.created_at,
	status: r.status as OfferStatus,
	decidedAt: r.decided_at,
	decidedBy: r.decided_by
});

export interface OpenJob {
	serviceId: string;
	date: string;
	special: boolean;
	note: string;
	slot: SlotKey;
	job: string;
	service: JobService;
	tone: JobTone;
	/** "9:30", or null on a special service (its note has the time). */
	time: string | null;
	/** When to arrive for it (the ticket's own rule), or null with no time. */
	arrive: string | null;
}

/**
 * Open slots this person could take: next `weeks` weeks, a day they hold no job on and are not
 * away for, a job their Training row says Trained.
 */
export async function openJobsFor(
	db: D1Database,
	rota: string,
	today: string,
	weeks = OFFER_WEEKS,
	now = new Date()
): Promise<OpenJob[]> {
	if (!rota) return [];
	const [services, people, training, meta, lists] = await Promise.all([
		servicesInRange(db, today, addDays(today, weeks * 7 - 1)),
		listPeople(db),
		listTraining(db),
		getMeta(db),
		listChecklists(db)
	]);
	const setup = meta?.setup ?? null;
	const me = people.find((p) => p.rota === rota);
	const row = me ? trainingRow(training, me) : undefined;
	if (!row) return [];
	const trained = (slot: SlotKey) =>
		String(row[SLOT_TRAINING[slot]] ?? '')
			.trim()
			.toLowerCase() === 'trained';
	// Days they already serve or are away: never offered anything that day.
	const busy = new Set(
		services
			.filter((s) => s.away.includes(rota) || slotsHeld(s.slots, rota).length)
			.map((s) => s.date)
	);
	const out: OpenJob[] = [];
	for (const s of services) {
		if (busy.has(s.date) || specialOver(now, s)) continue;
		// The service seats only (an empty Photo or Video is nobody doing it).
		for (const k of serviceSlots(s.slots, s.date)) {
			if (s.slots[k] !== '' || !trained(k)) continue;
			const info = SLOT_INFO[k];
			// The job as it would be theirs: the same time and arrive-by the ticket would show.
			const as = toCard(
				{ ...s, slots: { ...s.slots, [k]: rota } },
				rota,
				setup,
				lists,
				today
			).jobs.find((j) => j.slot === k);
			out.push({
				serviceId: s.id,
				date: s.date,
				special: s.special,
				note: s.note,
				slot: k,
				job: info.job,
				service: info.service as OpenJob['service'],
				tone: info.tone as OpenJob['tone'],
				time: as?.time ?? null,
				arrive: as?.arrive ?? null
			});
		}
	}
	return out;
}

async function getOffer(db: D1Database, id: string): Promise<SlotOffer | null> {
	const r = await db.prepare(`SELECT * FROM slot_offers WHERE id = ?`).bind(id).first<Row>();
	return r ? toOffer(r) : null;
}

async function setStatus(
	db: D1Database,
	id: string,
	status: OfferStatus,
	by: string,
	now: string
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE slot_offers SET status = ?, decided_at = ?, decided_by = ? WHERE id = ? AND status = 'open'`
		)
		.bind(status, now, by, id)
		.run();
	return (r.meta?.changes ?? 0) > 0;
}

export type TakeOutcome = { ok: true; message: string } | { ok: false; message: string };

const TAKEN = 'Someone has that job now.';

/** The `by` of a volunteer's own write: a Creative seat goes under a leader's name (sheet-by.ts). */
const byFor = async (db: D1Database, rota: string, slot: SlotKey) =>
	slotTeam(slot) === 'creative' ? ((await sheetByFor(db, rota)) ?? rota) : rota;

async function refresh(d: Deps) {
	try {
		await d.refresh?.();
	} catch (e) {
		console.error('[take] refresh failed', (e as Error).message);
	}
}

/**
 * "I'll do it": the signed-in person (locals.rota) goes on an open place at once. The same rule
 * as the list (`openJobsFor`); the write is guarded, so the first tap wins.
 */
export async function takeSlot(
	d: Deps,
	rota: string,
	input: { serviceId: string; slot: string },
	today: string,
	now = new Date().toISOString()
): Promise<TakeOutcome> {
	const { serviceId, slot } = input;
	if (!isSlotKey(slot)) return { ok: false, message: 'That job is not one the Schedule has.' };
	const jobs = await openJobsFor(d.db, rota, today, OFFER_WEEKS, new Date(now));
	const job = jobs.find((j) => j.serviceId === serviceId && j.slot === slot);
	if (!job) {
		const holder = (await getService(d.db, serviceId))?.slots[slot];
		// A double tap: the first one already put them on it.
		if (holder === rota) return { ok: true, message: 'You are already on it.' };
		if (holder) return { ok: false, message: TAKEN };
		return { ok: false, message: 'That job is not one you can take any more.' };
	}
	const res = await callAction(d.sheet, {
		action: 'setSlot',
		by: await byFor(d.db, rota, slot),
		id: serviceId,
		slot,
		value: rota,
		expected: ''
	});
	if (!res.ok) {
		if (res.reason !== 'stale') return { ok: false, message: refusalWords(res) };
		if (res.current !== rota) return { ok: false, message: TAKEN };
		return { ok: true, message: 'You are already on it.' };
	}
	await audit(d.db, rota, 'takeSlot', { serviceId, slot });
	// Taking it is "I'll be there". They held no job that day, so this is their only one.
	try {
		await storeConfirmation(d.db, rota, serviceId, slot);
	} catch (e) {
		console.error('[take] confirmation failed', (e as Error).message);
	}
	// Old offers for this place are settled: the taker's own is withdrawn, anyone else's is stale.
	await d.db
		.prepare(
			`UPDATE slot_offers SET status = CASE WHEN person = ?1 THEN 'withdrawn' ELSE 'stale' END,
			 decided_at = ?2, decided_by = ?1 WHERE service_id = ?3 AND slot = ?4 AND status = 'open'`
		)
		.bind(rota, now, serviceId, slot)
		.run();
	await refresh(d);
	return { ok: true, message: `Thank you! You're on ${job.job} on ${longDate(job.date)}.` };
}

/**
 * "Undo": the place goes back to open. Only when the audit log says this person took it in the
 * last UNDO_MINUTES and has not undone it since, and only while they still hold it.
 */
export async function giveBack(
	d: Deps,
	rota: string,
	input: { serviceId: string; slot: string },
	today: string,
	now = new Date()
): Promise<TakeOutcome> {
	const { serviceId, slot } = input;
	const late = {
		ok: false as const,
		message: 'It is too late to undo that. Use "I can\'t make it" on your Sunday instead.'
	};
	if (!isSlotKey(slot) || serviceId.slice(0, 10) < today) return late;
	const last = await d.db
		.prepare(
			`SELECT action, at FROM audit WHERE who = ? AND action IN ('takeSlot', 'giveBackSlot')
			 AND json_extract(detail, '$.serviceId') = ? AND json_extract(detail, '$.slot') = ?
			 ORDER BY id DESC LIMIT 1`
		)
		.bind(rota, serviceId, slot)
		.first<{ action: string; at: string }>();
	if (last?.action !== 'takeSlot' || now.getTime() - Date.parse(last.at) > UNDO_MINUTES * 60_000)
		return late;
	const res = await callAction(d.sheet, {
		action: 'setSlot',
		by: await byFor(d.db, rota, slot),
		id: serviceId,
		slot,
		value: '',
		expected: rota
	});
	if (!res.ok) return { ok: false, message: refusalWords(res) };
	await audit(d.db, rota, 'giveBackSlot', { serviceId, slot });
	await unconfirm(d.db, rota, serviceId);
	await refresh(d);
	return { ok: true, message: 'Undone. The job is open again.' };
}

export interface AdminOffer extends SlotOffer {
	date: string;
	job: string;
	service: JobService;
	tone: string;
}

/**
 * Offers for /admin: open ones on rows from today, and recently stale ones (filled some other
 * way) so the coordinator sees why one went. Open offers whose slot is no longer '' are marked
 * stale here first.
 */
export async function offersForAdmin(
	db: D1Database,
	today: string,
	now = new Date().toISOString()
): Promise<AdminOffer[]> {
	const services = await servicesInRange(db, today, addDays(today, 366));
	const byId = new Map(services.map((s) => [s.id, s]));
	const { results } = await db
		// Stale ones only for a week after they went stale, so the list does not grow.
		.prepare(
			`SELECT * FROM slot_offers WHERE status = 'open' OR (status = 'stale' AND decided_at >= ?)
			 ORDER BY created_at LIMIT 200`
		)
		.bind(new Date(Date.parse(now) - 7 * 864e5).toISOString())
		.all<Row>();
	const out: AdminOffer[] = [];
	for (const r of results.map(toOffer)) {
		const s = byId.get(r.serviceId);
		if (!s || !isSlotKey(r.slot) || specialOver(new Date(now), s)) continue;
		let status = r.status;
		if (status === 'open' && s.slots[r.slot] !== '') {
			await setStatus(db, r.id, 'stale', 'app', now);
			status = 'stale';
		}
		const info = SLOT_INFO[r.slot];
		out.push({
			...r,
			status,
			date: s.date,
			job: info.job,
			service: placeOn(s) ?? info.service,
			tone: info.tone
		});
	}
	return out.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export type AcceptOutcome =
	{ ok: true; message: string } | { ok: false; status: number; message: string };

/**
 * "Put them in": the coordinator `by` fills the slot with the offering person through
 * fillOpenSlot (setSlot, expected ''), then marks the offer accepted. A slot already filled
 * marks the offer stale and changes nothing in the Sheet.
 */
export async function acceptOffer(
	deps: EditDeps,
	by: string,
	id: string,
	today: string,
	now = new Date().toISOString()
): Promise<AcceptOutcome> {
	const o = await getOffer(deps.db, id);
	if (!o) return { ok: false, status: 404, message: 'That offer is not there any more.' };
	if (o.status !== 'open') {
		return { ok: false, status: 409, message: 'That offer is already closed.' };
	}
	const s = await getService(deps.db, o.serviceId);
	if (!s || s.date < today || specialOver(new Date(now), s)) {
		await setStatus(deps.db, id, 'stale', by, now);
		return { ok: false, status: 409, message: 'That service is no longer ahead.' };
	}
	if (s.slots[o.slot] !== '') {
		await setStatus(deps.db, id, 'stale', by, now);
		return { ok: false, status: 409, message: `That job is already filled: ${s.slots[o.slot]}.` };
	}
	const r = await fillOpenSlot(deps, by, { id: o.serviceId, slot: o.slot, person: o.person });
	if (!r.ok) {
		// The Sheet says the cell is not empty any more: the offer can never be taken now.
		if (r.status === 409) await setStatus(deps.db, id, 'stale', by, now);
		return { ok: false, status: r.status, message: r.message };
	}
	await setStatus(deps.db, id, 'accepted', by, now);
	await audit(deps.db, by, 'acceptOffer', { id });
	// Offering was their yes: store "I'll be there" for the jobs they now hold on that row, as a
	// yes to a cover ask does, so the new Sunday is not left at "Not yet" (D1 only, no email).
	// The mirror may not show the new job until the next sync, so it is added by hand.
	try {
		const held = heldSlots(s, o.person).split(',').filter(Boolean);
		const slots = [...new Set([...held, o.slot])].sort().join(',');
		await storeConfirmation(deps.db, o.person, o.serviceId, slots);
	} catch (e) {
		console.error('[offers] confirmation after accept failed', (e as Error).message);
	}
	return { ok: true, message: `${o.person} is on the rota for it now.` };
}
