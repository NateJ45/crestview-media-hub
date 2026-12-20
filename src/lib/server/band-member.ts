// What a band member does for themselves (docs/REFERENCE.md "Worship band rota", step 3): see their
// Sundays, say "I'll be there" or "I can't make it", offer to fill an open seat, ask for a swap,
// send the quarterly check-in, and read the band rota by first name. Sibling of band-rota.ts (which
// holds the leaders' writes and the seat guard); the person is ALWAYS `locals.rota`, never a form
// field. Archive, never delete; audit rows carry ids only, never a name or an email. Nothing here
// emails or pushes (step 5), and a decline never empties the seat by itself: a leader decides.
import { slotWarnings, factsFor, isSkillLevel, type SkillLevel } from '#lib/band.js';
import { audit, getMeta } from './db.js';
import { liveAway } from './away-store.js';
import {
	bandOver,
	listBandPeople,
	listBandServices,
	listPositions,
	memberMax,
	rosterMaxes,
	setBandSlot,
	type BandServiceView
} from './band-rota.js';
import { bandFirst, bandShort, guestNames } from './band-names.js';
import { TOLD, cleanReason } from '#lib/cant-words.js';
import { withdrawWorshipAsks, worshipAskWords } from './worship-asks.js';
import { rehearsalWords, type Rehearsal, type RunItem } from '#lib/band-rehearsal.js';
import { rehearsalResponses, rehearsalsFor } from './band-rehearsal.js';

const nowIso = (now?: Date) => (now ?? new Date()).toISOString();

export interface MySeat {
	serviceKey: string;
	date: string;
	kind: BandServiceView['kind'];
	name: string;
	place?: string;
	positionId: string;
	seat: number;
	slotId: number;
	callTime: string;
	/** The words: the structured rehearsal when a leader set one, else the service's own text. */
	rehearsalAt: string;
	/** The structured rehearsal, its run order and the person's own answer ('' = not yet). */
	rehearsal: { when: Rehearsal; items: RunItem[]; answer: '' | 'yes' | 'no' } | null;
	notes: string;
	confirmed: boolean;
	declined: boolean;
	/** The others on this service by first name and position id. */
	with: { first: string; positionId: string }[];
	/** Seats still open on this service (positions), so the page can say who is still needed. */
	openCount: number;
}

/** A person's seats on the services between two days, with their own answers. */
export async function mySundays(
	db: D1Database,
	rota: string,
	from: string,
	to: string
): Promise<MySeat[]> {
	const [services, conf, dec] = await Promise.all([
		listBandServices(db, from, to),
		db
			.prepare(`SELECT service_key FROM band_confirmations WHERE rota = ? AND archived_at IS NULL`)
			.bind(rota)
			.all<{ service_key: string }>(),
		db
			.prepare(
				`SELECT service_key, position_id, seat FROM band_declines
				 WHERE rota = ? AND archived_at IS NULL AND returned_at IS NULL`
			)
			.bind(rota)
			.all<{ service_key: string; position_id: string; seat: number }>()
	]);
	const confirmed = new Set((conf.results ?? []).map((r) => r.service_key));
	const declined = new Set(
		(dec.results ?? []).map((r) => `${r.service_key}|${r.position_id}|${r.seat}`)
	);
	const names = await guestNames(
		db,
		services.flatMap((s) => s.seats.map((x) => x.person))
	);
	const keys = services.filter((s) => s.needed).map((s) => s.key);
	const [rehearsals, answers] = await Promise.all([
		rehearsalsFor(db, keys),
		rehearsalResponses(db, keys, rota, false)
	]);
	const out: MySeat[] = [];
	for (const s of services) {
		if (!s.needed) continue;
		for (const x of s.seats) {
			if (x.person !== rota) continue;
			out.push({
				serviceKey: s.key,
				date: s.date,
				kind: s.kind,
				name: s.name,
				place: s.place,
				positionId: x.positionId,
				seat: x.seat,
				slotId: x.slotId,
				callTime: s.callTime,
				rehearsalAt: rehearsals.has(s.key)
					? rehearsalWords(rehearsals.get(s.key)!.rehearsal)
					: s.rehearsalAt,
				rehearsal: rehearsals.has(s.key)
					? {
							when: rehearsals.get(s.key)!.rehearsal,
							items: rehearsals.get(s.key)!.items,
							answer: answers.get(s.key)?.mine ?? ''
						}
					: null,
				notes: s.notes,
				confirmed: confirmed.has(s.key),
				declined: declined.has(`${s.key}|${x.positionId}|${x.seat}`),
				with: s.seats
					.filter((o) => o.person && o.person !== rota)
					.map((o) => ({ first: bandFirst(names, o.person), positionId: o.positionId })),
				openCount: s.seats.filter((o) => !o.person && !o.optional).length
			});
		}
	}
	return out;
}

type Result = { ok: true } | { ok: false; reason: 'not-yours' | 'gone' };

async function holds(
	db: D1Database,
	rota: string,
	serviceKey: string
): Promise<{ id: number; position_id: string; seat: number } | null> {
	return db
		.prepare(
			`SELECT id, position_id, seat FROM band_slots
			 WHERE service_key = ? AND person = ? AND archived_at IS NULL ORDER BY id LIMIT 1`
		)
		.bind(serviceKey, rota)
		.first<{ id: number; position_id: string; seat: number }>();
}

/** "I'll be there" (on) or taking it back (off). Only for a service the person holds a seat on. */
export async function setBandConfirm(
	db: D1Database,
	i: {
		rota: string;
		serviceKey: string;
		on: boolean;
		now?: Date;
		/** The worship leader writing down an answer this person gave them (recorded-answers.ts). */
		recordedBy?: string;
	}
): Promise<Result> {
	const seat = await holds(db, i.rota, i.serviceKey);
	if (!seat) return { ok: false, reason: 'not-yours' };
	const at = nowIso(i.now);
	if (i.on) {
		await db
			.prepare(
				`INSERT INTO band_confirmations
				   (service_key, rota, position_id, seat, confirmed_at, recorded_by)
				 VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT DO NOTHING`
			)
			.bind(i.serviceKey, i.rota, seat.position_id, seat.seat, at, i.recordedBy ?? null)
			.run();
		if (!i.recordedBy) await ownNow(db, 'band_confirmations', i.serviceKey, i.rota);
		// A yes answers a "can't" they said earlier: the person changed their mind.
		await db
			.prepare(
				`UPDATE band_declines SET returned_at = ?1
				 WHERE service_key = ?2 AND rota = ?3 AND archived_at IS NULL AND returned_at IS NULL`
			)
			.bind(at, i.serviceKey, i.rota)
			.run();
		await withdrawWorshipAsks(db, 'band', i.serviceKey, i.rota, i.now);
	} else {
		await db
			.prepare(
				`UPDATE band_confirmations SET archived_at = ?1
				 WHERE service_key = ?2 AND rota = ?3 AND archived_at IS NULL`
			)
			.bind(at, i.serviceKey, i.rota)
			.run();
	}
	await audit(db, i.recordedBy ?? i.rota, i.on ? 'band-confirm' : 'band-unconfirm', {
		service: i.serviceKey,
		...(i.recordedBy ? { recorded: true } : {})
	});
	return { ok: true };
}

/** The person has now said it themselves, so it no longer reads as recorded by a leader. */
const ownNow = (
	db: D1Database,
	table: 'band_confirmations' | 'band_declines',
	serviceKey: string,
	rota: string
) =>
	db
		.prepare(
			`UPDATE ${table} SET recorded_by = NULL
			 WHERE service_key = ?1 AND rota = ?2 AND archived_at IS NULL AND recorded_by IS NOT NULL`
		)
		.bind(serviceKey, rota)
		.run();

/**
 * "I can't make it" (on) or "I can make it after all" (off). The seat stays held until a leader
 * puts someone else in it; a decline only tells them. Taking a decline back works only while the
 * seat is still the person's, and clears nothing else but an ask still waiting. `reason` is for the
 * worship leaders only, on their own pages and in their own email; `suggested` is somebody
 * `coverPeople` named (the caller has checked), who is asked once (suggested-asks.ts). Neither is in
 * the audit row.
 */
export async function setBandDecline(
	db: D1Database,
	i: {
		rota: string;
		serviceKey: string;
		on: boolean;
		now?: Date;
		reason?: string;
		suggested?: string;
		/** The form said who is asked, and that the reason goes in the leaders' email. */
		told?: boolean;
		recordedBy?: string;
	}
): Promise<Result> {
	const seat = await holds(db, i.rota, i.serviceKey);
	if (!seat) return { ok: false, reason: 'not-yours' };
	const at = nowIso(i.now);
	if (i.on) {
		await db
			.prepare(
				`INSERT INTO band_declines
				   (service_key, rota, position_id, seat, declined_at, reason, suggested, recorded_by, told)
				 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) ON CONFLICT DO NOTHING`
			)
			.bind(
				i.serviceKey,
				i.rota,
				seat.position_id,
				seat.seat,
				at,
				cleanReason(i.reason) || null,
				i.suggested || null,
				i.recordedBy ?? null,
				i.told ? TOLD : null
			)
			.run();
		if (!i.recordedBy) await ownNow(db, 'band_declines', i.serviceKey, i.rota);
		await db
			.prepare(
				`UPDATE band_confirmations SET archived_at = ?1
				 WHERE service_key = ?2 AND rota = ?3 AND archived_at IS NULL`
			)
			.bind(at, i.serviceKey, i.rota)
			.run();
	} else {
		await db
			.prepare(
				`UPDATE band_declines SET returned_at = ?1
				 WHERE service_key = ?2 AND rota = ?3 AND archived_at IS NULL AND returned_at IS NULL`
			)
			.bind(at, i.serviceKey, i.rota)
			.run();
		await withdrawWorshipAsks(db, 'band', i.serviceKey, i.rota, i.now);
	}
	await audit(db, i.recordedBy ?? i.rota, i.on ? 'band-decline' : 'band-decline-back', {
		service: i.serviceKey,
		...(i.recordedBy ? { recorded: true } : {})
	});
	return { ok: true };
}

export interface CoverPerson {
	first: string;
	level: SkillLevel;
	/** Calm words for anything worth a second look, never a reason. */
	notes: string[];
}

/**
 * Who could cover a seat: band members who play (or lead, or are learning) its position and are not
 * already on that service. First names only. Away days are not shown, only used to leave out
 * people who are away; the leaders ask, the person never does.
 */
export async function coverList(
	db: D1Database,
	serviceKey: string,
	positionId: string,
	exceptRota: string
): Promise<CoverPerson[]> {
	const people = await coverPeople(db, serviceKey, positionId, exceptRota);
	return people.map(({ first, level, notes }) => ({ first, level, notes }));
}

/** The same people with who they are, for the server only (a pick, and the one email it sends). */
export async function coverPeople(
	db: D1Database,
	serviceKey: string,
	positionId: string,
	exceptRota: string
): Promise<(CoverPerson & { rota: string; label: string })[]> {
	const [people, maxes] = await Promise.all([
		listBandPeople(db, { withContact: false }),
		rosterMaxes(db)
	]);
	const svc = await db
		.prepare(`SELECT date FROM band_services WHERE service_key = ? AND archived_at IS NULL`)
		.bind(serviceKey)
		.first<{ date: string }>();
	if (!svc) return [];
	const all = await listBandServices(
		db,
		svc.date.slice(0, 7) + '-01',
		svc.date.slice(0, 7) + '-31'
	);
	const service = all.find((s) => s.key === serviceKey);
	if (!service) return [];
	const away = await liveAway(db, { from: svc.date, to: svc.date });
	const out: (CoverPerson & { rota: string; label: string })[] = [];
	for (const m of people.members) {
		if (m.rota === exceptRota) continue;
		const level = m.skills[positionId];
		if (!level || !isSkillLevel(level)) continue;
		if (service.seats.some((x) => x.person === m.rota)) continue;
		const mine = away.filter((a) => a.person === m.rota);
		const facts = factsFor({
			person: {
				rota: m.rota,
				max: memberMax(m, { maxPerMonth: maxes.get(m.rota) ?? '' }),
				skills: m.skills
			},
			service,
			positionId,
			seat: 0,
			services: all,
			away: mine
		});
		if (facts.away) continue;
		out.push({
			rota: m.rota,
			first: m.first,
			label: m.label,
			level,
			notes: slotWarnings(facts)
				.filter((w) => w.kind === 'monthly')
				.map((w) => w.word)
		});
	}
	const rank = { leads: 0, plays: 1, learning: 2 } as const;
	return out.sort((a, b) => rank[a.level] - rank[b.level] || a.first.localeCompare(b.first));
}

/** The seat someone holds on a service, for the form that says they can't make it. */
export const heldSeat = (db: D1Database, rota: string, serviceKey: string) =>
	holds(db, rota, serviceKey);

/** Who is on a seat, and the rota row its service belongs to. */
export const seatHeld = (
	db: D1Database,
	i: { serviceKey: string; positionId: string; seat: number }
) =>
	db
		.prepare(
			`SELECT s.person, v.service_id AS rowId FROM band_slots s
			 JOIN band_services v ON v.service_key = s.service_key
			 WHERE s.service_key = ?1 AND s.position_id = ?2 AND s.seat = ?3 AND s.archived_at IS NULL`
		)
		.bind(i.serviceKey, i.positionId, i.seat)
		.first<{ person: string; rowId: string }>();

export interface LiveAnswer {
	at: string;
	/** The leader who wrote it down, null when the person pressed it. */
	by: string | null;
}

/** A person's live answer on a service (recorded-answers.ts). */
export async function liveBandAnswer(
	db: D1Database,
	rota: string,
	serviceKey: string
): Promise<{ yes: LiveAnswer | null; cant: LiveAnswer | null }> {
	const [yes, cant] = await Promise.all([
		db
			.prepare(
				`SELECT confirmed_at AS at, recorded_by AS by FROM band_confirmations
				 WHERE service_key = ?1 AND rota = ?2 AND archived_at IS NULL`
			)
			.bind(serviceKey, rota)
			.first<LiveAnswer>(),
		db
			.prepare(
				`SELECT declined_at AS at, recorded_by AS by FROM band_declines
				 WHERE service_key = ?1 AND rota = ?2 AND archived_at IS NULL AND returned_at IS NULL
				 ORDER BY id DESC LIMIT 1`
			)
			.bind(serviceKey, rota)
			.first<LiveAnswer>()
	]);
	return { yes, cant };
}

/** Undo of a recorded answer: the one it ended, at the same moment, counts again. */
export async function replacedBandAnswer(
	db: D1Database,
	rota: string,
	serviceKey: string,
	was: 'yes' | 'no',
	at: string
): Promise<void> {
	await db
		.prepare(
			was === 'yes'
				? `UPDATE band_confirmations SET archived_at = NULL WHERE id = (
					   SELECT id FROM band_confirmations
					   WHERE service_key = ?1 AND rota = ?2 AND archived_at = ?3 ORDER BY id DESC LIMIT 1)`
				: `UPDATE band_declines SET returned_at = NULL
					 WHERE service_key = ?1 AND rota = ?2 AND returned_at = ?3 AND archived_at IS NULL`
		)
		.bind(serviceKey, rota, at)
		.run();
}

/** Which of a person's band answers on a date a leader wrote down: service key and leader. */
export async function ownBandRecorded(
	db: D1Database,
	rota: string,
	date: string
): Promise<{ id: string; by: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT c.service_key AS id, c.recorded_by AS by FROM band_confirmations c
			 JOIN band_services v ON v.service_key = c.service_key
			 WHERE c.rota = ?1 AND v.date = ?2 AND c.archived_at IS NULL AND c.recorded_by IS NOT NULL
			 UNION ALL
			 SELECT d.service_key, d.recorded_by FROM band_declines d
			 JOIN band_services v ON v.service_key = d.service_key
			 WHERE d.rota = ?1 AND v.date = ?2 AND d.archived_at IS NULL AND d.returned_at IS NULL
			   AND d.recorded_by IS NOT NULL`
		)
		.bind(rota, date)
		.all<{ id: string; by: string }>();
	return results;
}

/** What a worship leader may read beside an answer: never on a team page, an email or an alert. */
export interface SeatNote {
	/** Why they can't, when they gave a reason. */
	reason?: string;
	/** Who they thought could do it, by first name and last initial. */
	suggested?: string;
	/** The leader who wrote the answer down, by first name. */
	recordedBy?: string;
}

/** The notes beside the live answers of these services, by `serviceKey|positionId|seat`. */
export async function seatNotes(
	db: D1Database,
	services: Pick<BandServiceView, 'key' | 'seats'>[]
): Promise<Record<string, SeatNote>> {
	const keys = JSON.stringify(services.map((s) => s.key));
	if (!services.length) return {};
	const [conf, dec] = await Promise.all([
		db
			.prepare(
				`SELECT service_key, rota, recorded_by FROM band_confirmations
				 WHERE archived_at IS NULL AND recorded_by IS NOT NULL
				   AND service_key IN (SELECT value FROM json_each(?))`
			)
			.bind(keys)
			.all<{ service_key: string; rota: string; recorded_by: string }>(),
		db
			.prepare(
				`SELECT service_key, rota, position_id, seat, reason, suggested, recorded_by
				 FROM band_declines WHERE archived_at IS NULL AND returned_at IS NULL
				   AND service_key IN (SELECT value FROM json_each(?))`
			)
			.bind(keys)
			.all<{
				service_key: string;
				rota: string;
				position_id: string;
				seat: number;
				reason: string | null;
				suggested: string | null;
				recorded_by: string | null;
			}>()
	]);
	const [names, asked] = await Promise.all([
		guestNames(db, [
			...(dec.results ?? []).flatMap((r) => [r.suggested ?? '', r.recorded_by ?? '']),
			...(conf.results ?? []).map((r) => r.recorded_by)
		]),
		worshipAskWords(
			db,
			'band',
			services.map((s) => s.key)
		)
	]);
	const out: Record<string, SeatNote> = {};
	for (const s of services)
		for (const x of s.seats) {
			if (!x.person) continue;
			const no = (dec.results ?? []).find(
				(r) =>
					r.service_key === s.key &&
					r.position_id === x.positionId &&
					r.seat === x.seat &&
					r.rota === x.person
			);
			const yes = (conf.results ?? []).find((r) => r.service_key === s.key && r.rota === x.person);
			const by = no ? no.recorded_by : yes?.recorded_by;
			const note: SeatNote = {
				...(no?.reason ? { reason: no.reason } : {}),
				...(no?.suggested
					? {
							suggested: `${bandShort(names, no.suggested)} (${asked(s.key, x.positionId, no.suggested)})`
						}
					: {}),
				...(by ? { recordedBy: bandFirst(names, by) } : {})
			};
			if (Object.keys(note).length) out[`${s.key}|${x.positionId}|${x.seat}`] = note;
		}
	return out;
}

export interface CoverWish {
	serviceKey: string;
	date: string;
	positionId: string;
	seat: number;
	/** Who said they can't: the person asked is told they suggested them, never why. */
	rota: string;
	suggested: string;
}

/**
 * Suggestions still worth asking about: the "can't" stands, its person still holds the seat, the
 * day is ahead, and it was said between the two moments (long enough ago to have been taken back).
 */
export async function coverWishes(
	db: D1Database,
	i: { today: string; after: string; before: string }
): Promise<CoverWish[]> {
	const { results } = await db
		.prepare(
			`SELECT d.service_key AS serviceKey, v.date, d.position_id AS positionId, d.seat, d.rota, d.suggested
			 FROM band_declines d
			 JOIN band_services v ON v.service_key = d.service_key AND v.archived_at IS NULL
			 JOIN band_slots s ON s.service_key = d.service_key AND s.position_id = d.position_id
			   AND s.seat = d.seat AND s.archived_at IS NULL AND s.person = d.rota
			 WHERE d.suggested IS NOT NULL AND d.told = ${TOLD} AND d.archived_at IS NULL AND d.returned_at IS NULL
			   AND v.date >= ?1 AND d.declined_at >= ?2 AND d.declined_at <= ?3
			 ORDER BY d.id`
		)
		.bind(i.today, i.after, i.before)
		.all<CoverWish>();
	return results ?? [];
}

/** The seat a "can't" still stands on: whoever said it has not come back, and nobody is in it. */
export const declineStands = (
	db: D1Database,
	serviceKey: string,
	positionId: string,
	rota: string
) =>
	db
		.prepare(
			`SELECT d.seat FROM band_declines d
			 JOIN band_services v ON v.service_key = d.service_key AND v.archived_at IS NULL AND v.needed = 1
			 JOIN band_slots s ON s.service_key = d.service_key AND s.position_id = d.position_id
			   AND s.seat = d.seat AND s.archived_at IS NULL AND s.person = d.rota
			 WHERE d.service_key = ?1 AND d.position_id = ?2 AND d.rota = ?3
			   AND d.archived_at IS NULL AND d.returned_at IS NULL LIMIT 1`
		)
		.bind(serviceKey, positionId, rota)
		.first<{ seat: number }>();

export interface OpenSeat {
	slotId: number;
	serviceKey: string;
	date: string;
	kind: BandServiceView['kind'];
	name: string;
	positionId: string;
	offered: boolean;
}

/** Open seats the person could fill (they play the position, are not already on that service). */
export async function openSeatsFor(
	db: D1Database,
	rota: string,
	from: string,
	to: string,
	now = new Date()
): Promise<OpenSeat[]> {
	const [meta, services, people, offers] = await Promise.all([
		getMeta(db),
		listBandServices(db, from, to),
		listBandPeople(db, { withContact: false }),
		db
			.prepare(`SELECT slot_id FROM band_offers WHERE rota = ? AND withdrawn_at IS NULL`)
			.bind(rota)
			.all<{ slot_id: number }>()
	]);
	const skills = people.members.find((m) => m.rota === rota)?.skills ?? {};
	const offered = new Set((offers.results ?? []).map((o) => o.slot_id));
	const out: OpenSeat[] = [];
	for (const s of services) {
		if (!s.needed || bandOver(now, s, meta?.setup) || s.seats.some((x) => x.person === rota))
			continue;
		for (const x of s.seats) {
			if (x.person || x.optional || !skills[x.positionId]) continue;
			out.push({
				slotId: x.slotId,
				serviceKey: s.key,
				date: s.date,
				kind: s.kind,
				name: s.name,
				positionId: x.positionId,
				offered: offered.has(x.slotId)
			});
		}
	}
	return out;
}

/** "I can do this" on an open seat (or withdraw it). A leader still puts them in. */
export async function setBandOffer(
	db: D1Database,
	i: { rota: string; slotId: number; on: boolean; now?: Date }
): Promise<Result> {
	const seat = await db
		.prepare(
			`SELECT s.id, s.person, s.position_id, v.date, v.kind, v.name FROM band_slots s
			 JOIN band_services v ON v.service_key = s.service_key
			 WHERE s.id = ? AND s.archived_at IS NULL AND v.archived_at IS NULL`
		)
		.bind(i.slotId)
		.first<{
			id: number;
			person: string;
			position_id: string;
			date: string;
			kind: string;
			name: string;
		}>();
	if (!seat) return { ok: false, reason: 'gone' };
	if (i.on && (seat.person || bandOver(i.now ?? new Date(), seat, (await getMeta(db))?.setup)))
		return { ok: false, reason: 'gone' };
	const at = nowIso(i.now);
	if (i.on) {
		const skill = await db
			.prepare(
				`SELECT 1 AS x FROM band_skills WHERE rota = ? AND position_id = ? AND archived_at IS NULL`
			)
			.bind(i.rota, seat.position_id)
			.first();
		if (!skill) return { ok: false, reason: 'not-yours' };
		await db
			.prepare(
				`INSERT INTO band_offers (slot_id, rota, offered_at) VALUES (?1, ?2, ?3) ON CONFLICT DO NOTHING`
			)
			.bind(i.slotId, i.rota, at)
			.run();
	} else {
		await db
			.prepare(
				`UPDATE band_offers SET withdrawn_at = ?1 WHERE slot_id = ?2 AND rota = ?3 AND withdrawn_at IS NULL`
			)
			.bind(at, i.slotId, i.rota)
			.run();
	}
	await audit(db, i.rota, i.on ? 'band-offer' : 'band-offer-withdrawn', { slot: i.slotId });
	return { ok: true };
}

export interface LeaderInbox {
	declines: {
		serviceKey: string;
		date: string;
		first: string;
		positionId: string;
		/** Only where the form said the leaders' email carries it. */
		reason?: string;
		/** Who they suggested, by first name. */
		suggested?: string;
	}[];
	offers: { slotId: number; serviceKey: string; date: string; first: string; positionId: string }[];
	swaps: {
		id: number;
		first: string;
		positionId: string;
		date: string;
		withFirst: string;
		withDate: string;
	}[];
}

/** What waits on a worship leader: declines, offers on open seats, and swaps asked for. First names. */
export async function leaderInbox(
	db: D1Database,
	from: string,
	now = new Date()
): Promise<LeaderInbox> {
	const [meta, decAll, offAll, swAll] = await Promise.all([
		getMeta(db),
		db
			.prepare(
				// A place somebody else holds now (a leader put them in, or they said yes) is settled.
				`SELECT d.service_key, v.date, v.kind, v.name, d.rota, d.position_id, d.reason, d.suggested, d.told
				 FROM band_declines d
				 JOIN band_services v ON v.service_key = d.service_key
				 JOIN band_slots x ON x.service_key = d.service_key AND x.position_id = d.position_id
				   AND x.seat = d.seat AND x.archived_at IS NULL AND x.person = d.rota
				 WHERE d.archived_at IS NULL AND d.returned_at IS NULL AND v.date >= ? AND v.archived_at IS NULL
				 ORDER BY v.date`
			)
			.bind(from)
			.all<{
				service_key: string;
				date: string;
				kind: string;
				name: string;
				rota: string;
				position_id: string;
				reason: string | null;
				suggested: string | null;
				told: number | null;
			}>(),
		db
			.prepare(
				`SELECT o.slot_id, s.service_key, v.date, v.kind, v.name, o.rota, s.position_id FROM band_offers o
				 JOIN band_slots s ON s.id = o.slot_id AND s.archived_at IS NULL AND s.person = ''
				 JOIN band_services v ON v.service_key = s.service_key AND v.archived_at IS NULL
				 WHERE o.withdrawn_at IS NULL AND v.date >= ? ORDER BY v.date`
			)
			.bind(from)
			.all<{
				slot_id: number;
				service_key: string;
				date: string;
				kind: string;
				name: string;
				rota: string;
				position_id: string;
			}>(),
		db
			.prepare(
				`SELECT w.id, a.person AS a_person, a.position_id, va.date AS a_date,
				        va.kind AS a_kind, va.name AS a_name, b.person AS b_person, vb.date AS b_date,
				        vb.kind AS b_kind, vb.name AS b_name
				 FROM band_swaps w
				 JOIN band_slots a ON a.id = w.slot_id AND a.archived_at IS NULL
				 JOIN band_slots b ON b.id = w.with_slot_id AND b.archived_at IS NULL
				 JOIN band_services va ON va.service_key = a.service_key
				 JOIN band_services vb ON vb.service_key = b.service_key
				 WHERE w.state = 'open' AND va.date >= ?1 AND vb.date >= ?1 ORDER BY va.date`
			)
			.bind(from)
			.all<{
				id: number;
				a_person: string;
				position_id: string;
				a_date: string;
				a_kind: string;
				a_name: string;
				b_person: string;
				b_date: string;
				b_kind: string;
				b_name: string;
			}>()
	]);
	// A seat at a service that has ended is nobody's to fill, or to swap.
	const over = (v: { date: string; kind: string; name: string }) => bandOver(now, v, meta?.setup);
	const dec = { results: (decAll.results ?? []).filter((r) => !over(r)) };
	const off = { results: (offAll.results ?? []).filter((r) => !over(r)) };
	const sw = {
		results: (swAll.results ?? []).filter(
			(r) =>
				!over({ date: r.a_date, kind: r.a_kind, name: r.a_name }) &&
				!over({ date: r.b_date, kind: r.b_kind, name: r.b_name })
		)
	};
	const names = await guestNames(db, [
		...dec.results.flatMap((r) => [r.rota, r.suggested ?? '']),
		...off.results.map((r) => r.rota),
		...sw.results.flatMap((r) => [r.a_person, r.b_person])
	]);
	return {
		declines: dec.results.map((r) => ({
			serviceKey: r.service_key,
			date: r.date,
			first: bandFirst(names, r.rota),
			positionId: r.position_id,
			...(r.reason && r.told === TOLD ? { reason: r.reason } : {}),
			...(r.suggested ? { suggested: bandFirst(names, r.suggested) } : {})
		})),
		offers: off.results.map((r) => ({
			slotId: r.slot_id,
			serviceKey: r.service_key,
			date: r.date,
			first: bandFirst(names, r.rota),
			positionId: r.position_id
		})),
		swaps: sw.results.map((r) => ({
			id: r.id,
			first: bandFirst(names, r.a_person),
			positionId: r.position_id,
			date: r.a_date,
			withFirst: bandFirst(names, r.b_person),
			withDate: r.b_date
		}))
	};
}

// ---------- swaps ----------

export interface SwapChoice {
	slotId: number;
	serviceKey: string;
	date: string;
	kind: BandServiceView['kind'];
	name: string;
	first: string;
}

/** Seats of the same position held by someone else on a later service: what a swap may ask for. */
export async function swapChoices(
	db: D1Database,
	rota: string,
	slotId: number,
	from: string,
	to: string
): Promise<SwapChoice[]> {
	const services = await listBandServices(db, from, to);
	let position = '';
	for (const s of services)
		for (const x of s.seats) if (x.slotId === slotId && x.person === rota) position = x.positionId;
	if (!position) return [];
	const names = await guestNames(
		db,
		services.flatMap((s) => s.seats.map((x) => x.person))
	);
	const out: SwapChoice[] = [];
	for (const s of services)
		for (const x of s.seats)
			if (s.needed && x.positionId === position && x.person && x.person !== rota)
				out.push({
					slotId: x.slotId,
					serviceKey: s.key,
					date: s.date,
					kind: s.kind,
					name: s.name,
					first: bandFirst(names, x.person)
				});
	return out;
}

/** Ask to swap: the person's own seat for another person's seat of the same position. */
export async function askBandSwap(
	db: D1Database,
	i: { rota: string; slotId: number; withSlotId: number; now?: Date }
): Promise<{ ok: true } | { ok: false; reason: 'not-yours' | 'gone' | 'mismatch' }> {
	const [a, b] = await Promise.all([
		db
			.prepare(`SELECT person, position_id FROM band_slots WHERE id = ? AND archived_at IS NULL`)
			.bind(i.slotId)
			.first<{ person: string; position_id: string }>(),
		db
			.prepare(`SELECT person, position_id FROM band_slots WHERE id = ? AND archived_at IS NULL`)
			.bind(i.withSlotId)
			.first<{ person: string; position_id: string }>()
	]);
	if (!a || a.person !== i.rota) return { ok: false, reason: 'not-yours' };
	if (!b || !b.person || b.person === i.rota) return { ok: false, reason: 'gone' };
	if (a.position_id !== b.position_id) return { ok: false, reason: 'mismatch' };
	await db
		.prepare(
			`INSERT INTO band_swaps (slot_id, with_slot_id, asked_by, asked_at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT DO NOTHING`
		)
		.bind(i.slotId, i.withSlotId, i.rota, nowIso(i.now))
		.run();
	await audit(db, i.rota, 'band-swap-ask', { slot: i.slotId, with: i.withSlotId });
	return { ok: true };
}

/** Swaps the person asked for that wait on a leader, by id and the two days. */
export async function mySwaps(db: D1Database, rota: string) {
	const { results } = await db
		.prepare(
			`SELECT w.id, va.date AS a_date, vb.date AS b_date FROM band_swaps w
			 JOIN band_slots a ON a.id = w.slot_id JOIN band_services va ON va.service_key = a.service_key
			 JOIN band_slots b ON b.id = w.with_slot_id JOIN band_services vb ON vb.service_key = b.service_key
			 WHERE w.state = 'open' AND w.asked_by = ? ORDER BY va.date`
		)
		.bind(rota)
		.all<{ id: number; a_date: string; b_date: string }>();
	return (results ?? []).map((r) => ({ id: r.id, date: r.a_date, withDate: r.b_date }));
}

/** The person takes their own open swap back. */
export async function withdrawBandSwap(db: D1Database, rota: string, id: number, now?: Date) {
	const r = await db
		.prepare(
			`UPDATE band_swaps SET state = 'lapsed', decided_at = ?1, decided_by = ?2
			 WHERE id = ?3 AND asked_by = ?2 AND state = 'open'`
		)
		.bind(nowIso(now), rota, id)
		.run();
	if (r.meta?.changes) await audit(db, rota, 'band-swap-withdrawn', { swap: id });
	return !!r.meta?.changes;
}

/**
 * A leader's answer. Approving is two guarded seat writes naming who holds each now; if the second
 * is refused the first is put back, so a swap is never half done.
 */
export async function decideBandSwap(
	db: D1Database,
	i: { id: number; approve: boolean; by: string; now?: Date }
): Promise<{ ok: true } | { ok: false; reason: 'gone' | 'stale' }> {
	const sw = await db
		.prepare(`SELECT slot_id, with_slot_id FROM band_swaps WHERE id = ? AND state = 'open'`)
		.bind(i.id)
		.first<{ slot_id: number; with_slot_id: number }>();
	if (!sw) return { ok: false, reason: 'gone' };
	const at = nowIso(i.now);
	if (!i.approve) {
		await db
			.prepare(
				`UPDATE band_swaps SET state = 'kept', decided_at = ?1, decided_by = ?2 WHERE id = ?3 AND state = 'open'`
			)
			.bind(at, i.by, i.id)
			.run();
		await audit(db, i.by, 'band-swap-kept', { swap: i.id });
		return { ok: true };
	}
	const rows = await Promise.all(
		[sw.slot_id, sw.with_slot_id].map((id) =>
			db
				.prepare(
					`SELECT service_key, position_id, seat, person FROM band_slots WHERE id = ? AND archived_at IS NULL`
				)
				.bind(id)
				.first<{ service_key: string; position_id: string; seat: number; person: string }>()
		)
	);
	const [a, b] = rows;
	if (!a || !b || !a.person || !b.person) return { ok: false, reason: 'stale' };
	const w1 = await setBandSlot(db, {
		serviceKey: a.service_key,
		positionId: a.position_id,
		seat: a.seat,
		person: b.person,
		expected: a.person,
		by: i.by,
		now: i.now
	});
	if (!w1.ok) return { ok: false, reason: 'stale' };
	const w2 = await setBandSlot(db, {
		serviceKey: b.service_key,
		positionId: b.position_id,
		seat: b.seat,
		person: a.person,
		expected: b.person,
		by: i.by,
		now: i.now
	});
	if (!w2.ok) {
		await setBandSlot(db, {
			serviceKey: a.service_key,
			positionId: a.position_id,
			seat: a.seat,
			person: a.person,
			expected: b.person,
			by: i.by,
			undo: true,
			now: i.now
		});
		return { ok: false, reason: 'stale' };
	}
	await db
		.prepare(
			`UPDATE band_swaps SET state = 'approved', decided_at = ?1, decided_by = ?2 WHERE id = ?3 AND state = 'open'`
		)
		.bind(at, i.by, i.id)
		.run();
	await audit(db, i.by, 'band-swap-approved', { swap: i.id });
	return { ok: true };
}

// ---------- the quarterly check-in ----------

export interface BandCheckIn {
	/** 'all' | 'cont' | 'trad' | words. */
	services: string;
	maxPerMonth: string;
	/** Position ids the person would like to try. */
	wants: string[];
	note: string;
}

const clean = (s: unknown, n: number) =>
	String(s ?? '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, n);

/** Store the answers (never a contact), and carry the monthly limit and services onto the member. */
export async function saveBandCheckIn(
	db: D1Database,
	rota: string,
	a: BandCheckIn,
	now?: Date
): Promise<void> {
	const body = {
		services: clean(a.services, 120),
		maxPerMonth: /^[1-9]$/.test(String(a.maxPerMonth)) ? String(a.maxPerMonth) : '',
		wants: a.wants
			.map((w) => clean(w, 40))
			.filter(Boolean)
			.slice(0, 12),
		note: clean(a.note, 500)
	};
	const at = nowIso(now);
	await db
		.prepare(`INSERT INTO band_forms (rota, kind, answers, sent_at) VALUES (?1, 'checkin', ?2, ?3)`)
		.bind(rota, JSON.stringify(body), at)
		.run();
	await db
		.prepare(
			`UPDATE band_members SET max_per_month = ?1, services = ?2, note = ?3, updated_at = ?4, updated_by = ?5
			 WHERE rota = ?5 AND archived_at IS NULL`
		)
		.bind(body.maxPerMonth, body.services, body.note, at, rota)
		.run();
	await audit(db, rota, 'band-checkin', {});
}

/** When the person last sent a check-in (an ISO moment), or null. */
export async function lastBandCheckIn(db: D1Database, rota: string): Promise<string | null> {
	const r = await db
		.prepare(
			`SELECT max(sent_at) AS at FROM band_forms WHERE rota = ? AND kind = 'checkin' AND archived_at IS NULL`
		)
		.bind(rota)
		.first<{ at: string | null }>();
	return r?.at ?? null;
}

/** Check-ins sent since a moment: the id and first name only (a leader alert, band-mail.ts). */
export async function recentBandCheckIns(
	db: D1Database,
	since: string
): Promise<{ id: number; first: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT id, rota FROM band_forms
			 WHERE kind = 'checkin' AND archived_at IS NULL AND sent_at >= ? ORDER BY sent_at`
		)
		.bind(since)
		.all<{ id: number; rota: string }>();
	const names = await guestNames(
		db,
		(results ?? []).map((r) => r.rota)
	);
	return (results ?? []).map((r) => ({ id: r.id, first: bandFirst(names, r.rota) }));
}

// ---------- the band rota by first name ----------

export interface RotaRow {
	key: string;
	date: string;
	kind: BandServiceView['kind'];
	name: string;
	seats: { positionId: string; first: string; mine: boolean }[];
}

/** The needed services in a span, each seat by FIRST name (open seats ''). Nothing private. */
export async function bandRotaByFirst(
	db: D1Database,
	rota: string,
	from: string,
	to: string
): Promise<RotaRow[]> {
	const services = await listBandServices(db, from, to);
	const names = await guestNames(
		db,
		services.flatMap((s) => s.seats.map((x) => x.person))
	);
	return services
		.filter((s) => s.needed)
		.map((s) => ({
			key: s.key,
			date: s.date,
			kind: s.kind,
			name: s.name,
			seats: s.seats
				.filter((x) => x.person || !x.optional)
				.map((x) => ({
					positionId: x.positionId,
					first: bandFirst(names, x.person),
					mine: x.person === rota
				}))
		}));
}

export { listPositions };

// ---------- the calendar feed ----------

const icsEscape = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');

/** VEVENT lines for the person's own band seats (title, position, call time; nobody else's name). */
export async function bandCalendarEvents(
	db: D1Database,
	rota: string,
	from: string,
	to: string,
	stamp: string
): Promise<string[]> {
	const [mine, positions] = await Promise.all([mySundays(db, rota, from, to), listPositions(db)]);
	const nameOf = new Map(positions.map((p) => [p.id, p.name]));
	const seatEvents = mine
		.filter((m) => !m.declined)
		.map((m) => {
			const ymd = m.date.replaceAll('-', '');
			const t = /^(\d{1,2}):(\d{2})/.exec(m.callTime);
			const start = t ? `${ymd}T${t[1].padStart(2, '0')}${t[2]}00` : `${ymd}T080000`;
			const hh = t ? Math.min(Number(t[1]) + 3, 23) : 11;
			const end = `${ymd}T${String(hh).padStart(2, '0')}${t ? t[2] : '00'}00`;
			const title = `Worship band: ${nameOf.get(m.positionId) ?? 'band'}${m.name ? ` (${m.name})` : ''}`;
			return [
				'BEGIN:VEVENT',
				`UID:band-${m.serviceKey}-${m.positionId}-${m.seat}@crestview-media-hub`,
				`DTSTAMP:${stamp}`,
				`DTSTART;TZID=America/New_York:${start}`,
				`DTEND;TZID=America/New_York:${end}`,
				`SUMMARY:${icsEscape(title)}`,
				...(m.place ? [`LOCATION:${icsEscape(m.place)}`] : []),
				...(m.rehearsalAt ? [`DESCRIPTION:${icsEscape(`Rehearsal: ${m.rehearsalAt}`)}`] : []),
				'END:VEVENT'
			].join('\r\n');
		});
	// One event for each rehearsal a leader has dated, for the people who hold a seat on that
	// service (a person with two seats gets one). No names, no note: the place and the time only.
	const seen = new Set<string>();
	const rehearsalEvents: string[] = [];
	for (const m of mine) {
		if (m.declined || !m.rehearsal || seen.has(m.serviceKey)) continue;
		seen.add(m.serviceKey);
		const r = m.rehearsal.when;
		const ymd = r.date.replaceAll('-', '');
		const t = /^(\d{2}):(\d{2})$/.exec(r.time);
		const end = t
			? `${ymd}T${String(Math.min(Number(t[1]) + 2, 23)).padStart(2, '0')}${t[2]}00`
			: '';
		rehearsalEvents.push(
			[
				'BEGIN:VEVENT',
				`UID:band-rehearsal-${m.serviceKey}@crestview-media-hub`,
				`DTSTAMP:${stamp}`,
				t ? `DTSTART;TZID=America/New_York:${ymd}T${t[1]}${t[2]}00` : `DTSTART;VALUE=DATE:${ymd}`,
				...(t ? [`DTEND;TZID=America/New_York:${end}`] : []),
				`SUMMARY:${icsEscape('Worship band rehearsal')}`,
				...(r.place ? [`LOCATION:${icsEscape(r.place)}`] : []),
				'END:VEVENT'
			].join('\r\n')
		);
	}
	return [...seatEvents, ...rehearsalEvents];
}
