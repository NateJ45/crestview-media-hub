// "Open jobs you're trained for" on My Sundays, and the offers that come from it.
//
// A volunteer sees open slots (value '') in the next eight weeks on days they are not already
// on and not away, only for jobs their Training row says Trained. "I can do this" stores an
// offer in D1 (slot_offers, migration 0026); nothing goes to the Sheet, because setSlot is a
// coordinator action. A coordinator puts them in from /admin through the same path as
// "Put them in" for a decline (fillOpenSlot: setSlot with expected '', so a slot filled
// meanwhile is refused, never overwritten). Nobody is emailed by any of this.
import type { SlotKey } from '#lib/rota-types.js';
import { SERVICE_SLOT_KEYS, SLOT_KEYS } from '#lib/rota-types.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import type { JobService } from '#lib/team.js';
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
import { heldSlots, storeConfirmation } from './confirmations.js';
import { toCard } from './team-sundays.js';
import { trainingRow } from './training-paths.js';

export const OFFER_WEEKS = 8;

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

const isSlot = (v: string): v is SlotKey => (SLOT_KEYS as readonly string[]).includes(v);

export interface OpenJob {
	serviceId: string;
	date: string;
	special: boolean;
	note: string;
	slot: SlotKey;
	job: string;
	service: 'Traditional' | 'Contemporary';
	tone: 'sound' | 'pp' | 'stream' | 'cam';
	/** "9:30", or null on a special service (its note has the time). */
	time: string | null;
	/** When to arrive for it (the ticket's own rule), or null with no time. */
	arrive: string | null;
	/** This person's open offer for it, if they made one. */
	offer: { id: string; createdAt: string } | null;
}

/**
 * Open slots this person could take: next `weeks` weeks, a day they hold no job on and are not
 * away for, a job their Training row says Trained. Their own open offers ride along.
 */
export async function openJobsFor(
	db: D1Database,
	rota: string,
	today: string,
	weeks = OFFER_WEEKS
): Promise<OpenJob[]> {
	if (!rota) return [];
	const [services, people, training, offers, meta, lists] = await Promise.all([
		servicesInRange(db, today, addDays(today, weeks * 7 - 1)),
		listPeople(db),
		listTraining(db),
		offersBy(db, rota),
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
			.filter((s) => s.away.includes(rota) || SLOT_KEYS.some((k) => s.slots[k] === rota))
			.map((s) => s.date)
	);
	const out: OpenJob[] = [];
	for (const s of services) {
		if (busy.has(s.date)) continue;
		// Only the six service jobs can be open (an empty Photo or Video is nobody doing it).
		for (const k of SERVICE_SLOT_KEYS) {
			if (s.slots[k] !== '' || !trained(k)) continue;
			const info = SLOT_INFO[k];
			const mine = offers.find((o) => o.serviceId === s.id && o.slot === k);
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
				arrive: as?.arrive ?? null,
				offer: mine ? { id: mine.id, createdAt: mine.createdAt } : null
			});
		}
	}
	return out;
}

async function offersBy(db: D1Database, person: string): Promise<SlotOffer[]> {
	const { results } = await db
		.prepare(`SELECT * FROM slot_offers WHERE person = ? AND status = 'open' ORDER BY created_at`)
		.bind(person)
		.all<Row>();
	return results.map(toOffer);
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

export type OfferOutcome =
	{ ok: true; message: string; id: string } | { ok: false; message: string };

/** "I can do this". The person is always the signed-in one (locals.rota). */
export async function offerSlot(
	db: D1Database,
	rota: string,
	input: { serviceId: string; slot: string },
	today: string,
	now = new Date().toISOString()
): Promise<OfferOutcome> {
	const { serviceId, slot } = input;
	if (!isSlot(slot)) return { ok: false, message: 'That job is not one the Schedule has.' };
	const jobs = await openJobsFor(db, rota, today);
	const job = jobs.find((j) => j.serviceId === serviceId && j.slot === slot);
	if (!job) {
		const s = await getService(db, serviceId);
		if (s && s.slots[slot] !== '') return { ok: false, message: 'Someone has that job now.' };
		return { ok: false, message: 'That job is not one you can offer for any more.' };
	}
	if (job.offer) return { ok: true, id: job.offer.id, message: 'You have already offered.' };
	const id = crypto.randomUUID();
	try {
		await db
			.prepare(
				`INSERT INTO slot_offers (id, service_id, slot, person, created_at) VALUES (?, ?, ?, ?, ?)`
			)
			.bind(id, serviceId, slot, rota, now)
			.run();
	} catch (e) {
		// A double tap: the unique index lets only the first in.
		const again = (await offersBy(db, rota)).find(
			(o) => o.serviceId === serviceId && o.slot === slot
		);
		if (again) return { ok: true, id: again.id, message: 'You have already offered.' };
		throw e;
	}
	await audit(db, rota, 'offerSlot', { id, serviceId, slot });
	return {
		ok: true,
		id,
		message: 'Thank you. The leaders will see your offer and put you in. Nobody is emailed.'
	};
}

/** Take your own open offer back. */
export async function withdrawOffer(
	db: D1Database,
	rota: string,
	id: string,
	now = new Date().toISOString()
): Promise<{ ok: boolean; message: string }> {
	const o = await getOffer(db, id);
	if (!o || o.person !== rota) return { ok: false, message: 'That offer is not there any more.' };
	if (o.status !== 'open') return { ok: false, message: 'That offer is already closed.' };
	await setStatus(db, id, 'withdrawn', rota, now);
	await audit(db, rota, 'withdrawOffer', { id });
	return { ok: true, message: 'Offer taken back.' };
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
		if (!s || !isSlot(r.slot)) continue;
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
			service: info.service,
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
	if (!s || s.date < today) {
		await setStatus(deps.db, id, 'stale', by, now);
		return { ok: false, status: 409, message: 'That Sunday is no longer ahead.' };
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
