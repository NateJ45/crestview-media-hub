// The worship band rota in the hub (foundations). Tables: migration 0200. This is the ONLY module
// that touches `band_*` tables (a spec scans src for it). Dark behind the hub setting `bandRota`:
// off, `overlayBand` sets no flag, so nobody is on the band rota and nothing else changes.
// - Members: Roster people with a band flag, mastered in `band_members` (like `creative_members`)
//   and laid onto the mirror's people by the pull (`overlayBand`, called beside `overlayCreative`).
// - Positions and templates: code defaults (src/lib/band.ts) until a leader's rows replace them.
// - Writes are one guarded statement naming what they leave (`expected`), archive never delete, and
//   an audit row of ids only, never a name or an email. Never a phone or any contact here.
import { error } from '@sveltejs/kit';
import {
	DEFAULT_POSITIONS,
	DEFAULT_TEMPLATES,
	SERVICE_KIND_LABELS,
	bandServiceName,
	bandMonthMax,
	isPositionKind,
	isServiceKind,
	isSkillLevel,
	seatsOf,
	serviceKey,
	serviceWarnings,
	type BandPosition,
	type PositionKind,
	type ServiceKind,
	type SkillLevel,
	type TemplateRow
} from '#lib/band.js';
import type { HubSettings } from '#lib/hub-settings.js';
import type { Person, Snapshot } from '#lib/rota-types.js';
import { isGuestKey } from '#lib/worship-access.js';
import { bandFirst, bandShort, guestExists, guestNames } from './band-names.js';
import { audit, listPeople, servicesInRange } from './db.js';
import { isFirstService, serviceKeyOf, serviceName } from '#lib/catalog.js';
import { servicesOn } from '#lib/slots.js';
import { guestFull, worshipGuests } from './event-guests.js';
import { getHubSettings } from './hub-settings.js';
import { personKeyOf } from './teams-screen.js';

/** Is the band rota switched on? Off is the default. */
export const bandOn = (s: Pick<HubSettings, 'bandRota'> | null | undefined): boolean =>
	s?.bandRota === true;

// ---------- members ----------

export interface BandMember {
	rota: string;
	since: string;
	maxPerMonth: string;
	services: string;
	note: string;
}

export interface BandState {
	/** Live members by rota name. */
	members: Set<string>;
	/** Every member row, archived included (rota name to archived_at). */
	memberRows: Map<string, string | null>;
}

export async function readBand(db: D1Database): Promise<BandState> {
	const r = await db
		.prepare(`SELECT rota, archived_at FROM band_members`)
		.all<{ rota: string; archived_at: string | null }>();
	const memberRows = new Map<string, string | null>();
	const members = new Set<string>();
	for (const m of r.results ?? []) {
		memberRows.set(m.rota, m.archived_at);
		if (!m.archived_at) members.add(m.rota);
	}
	return { members, memberRows };
}

/** Is this key (a rota name or `guest:<sign-in id>`) a live band member? Never throws. */
export async function isBandMember(db: D1Database, key: string): Promise<boolean> {
	if (!key) return false;
	const r = await db
		.prepare(`SELECT 1 AS x FROM band_members WHERE rota = ? AND archived_at IS NULL`)
		.bind(key)
		.first<{ x: number }>()
		.catch(() => null);
	return !!r;
}

/** Live members, oldest first. */
export async function listBandMembers(db: D1Database): Promise<BandMember[]> {
	const r = await db
		.prepare(
			`SELECT rota, since, max_per_month, services, note FROM band_members
			 WHERE archived_at IS NULL ORDER BY since, rota`
		)
		.all<{ rota: string; since: string; max_per_month: string; services: string; note: string }>();
	return (r.results ?? []).map((m) => ({
		rota: m.rota,
		since: m.since,
		maxPerMonth: m.max_per_month,
		services: m.services,
		note: m.note
	}));
}

export type MemberResult =
	{ ok: true; changed: boolean } | { ok: false; reason: 'not-roster' | 'stale'; now?: boolean };

// A band member is a Roster rota name or `guest:<sign-in id>` (a worship person off the Roster who has
// signed in; their key is `personKey(locals)`). The columns named `rota` hold either.

/**
 * Put someone on the band rota or take them off. `expected` is what the caller saw (on or off):
 * a stale answer changes nothing and says what is held now. Only a person the Roster holds, or a
 * signed-in worship person (`guest:<id>` that exists in the sign-in table), can be added. Taking off archives the row; adding again revives it. The audit row carries the rota name
 * as an id would, never an email.
 */
export async function setBandMember(
	db: D1Database,
	i: {
		rota: string;
		on: boolean;
		expected: boolean;
		by: string;
		now?: Date;
		/** The Roster write that made this person has just been accepted: its mirror row comes with the next pull. */
		rosterAccepted?: boolean;
	}
): Promise<MemberResult> {
	const rota = i.rota.trim();
	const at = (i.now ?? new Date()).toISOString();
	const state = await readBand(db);
	const current = state.members.has(rota);
	if (current !== i.expected) return { ok: false, reason: 'stale', now: current };
	if (current === i.on) return { ok: true, changed: false };
	if (i.on) {
		const known = isGuestKey(rota)
			? await guestExists(db, rota)
			: await db
					.prepare(`SELECT 1 AS x FROM people WHERE lower(trim(rota)) = ?`)
					.bind(rota.toLowerCase())
					.first();
		if (!known && !i.rosterAccepted) return { ok: false, reason: 'not-roster' };
		const had = state.memberRows.has(rota);
		const res = had
			? await db
					.prepare(
						`UPDATE band_members SET archived_at = NULL, updated_at = ?1, updated_by = ?2
						 WHERE rota = ?3 AND archived_at IS NOT NULL`
					)
					.bind(at, i.by, rota)
					.run()
			: await db
					.prepare(
						`INSERT OR IGNORE INTO band_members (rota, since, updated_at, updated_by)
						 VALUES (?1, ?2, ?2, ?3)`
					)
					.bind(rota, at.slice(0, 10), i.by)
					.run();
		if (!(res.meta?.changes ?? 0)) {
			return { ok: false, reason: 'stale', now: (await readBand(db)).members.has(rota) };
		}
	} else {
		const res = await db
			.prepare(
				`UPDATE band_members SET archived_at = ?1, updated_at = ?1, updated_by = ?2
				 WHERE rota = ?3 AND archived_at IS NULL`
			)
			.bind(at, i.by, rota)
			.run();
		if (!(res.meta?.changes ?? 0)) {
			return { ok: false, reason: 'stale', now: (await readBand(db)).members.has(rota) };
		}
	}
	await audit(db, i.by, i.on ? 'band-member-add' : 'band-member-archive', { rota });
	return { ok: true, changed: true };
}

// ---------- positions and templates ----------

interface PositionRow {
	id: string;
	name: string;
	kind: string;
	sort: number;
	archived_at: string | null;
}

/**
 * The positions in use: the code defaults, each replaced by a stored row of the same id (renamed,
 * reordered or archived), plus any added by a leader. Archived ones are left out. Order by `sort`.
 */
export async function listPositions(db: D1Database): Promise<BandPosition[]> {
	const r = await db
		.prepare(`SELECT id, name, kind, sort, archived_at FROM band_positions`)
		.all<PositionRow>();
	const stored = new Map((r.results ?? []).map((p) => [p.id, p]));
	const out: BandPosition[] = [];
	for (const d of DEFAULT_POSITIONS) {
		const s = stored.get(d.id);
		if (!s) out.push(d);
		else if (!s.archived_at && isPositionKind(s.kind))
			out.push({ id: s.id, name: s.name, kind: s.kind, sort: s.sort });
		stored.delete(d.id);
	}
	for (const s of stored.values()) {
		if (!s.archived_at && isPositionKind(s.kind))
			out.push({ id: s.id, name: s.name, kind: s.kind, sort: s.sort });
	}
	return out.sort((a, b) => a.sort - b.sort);
}

/**
 * The usual band for a kind of service: the live rows when the table holds any for that kind,
 * else the code default (Traditional and special start with none).
 */
export async function listTemplate(db: D1Database, kind: ServiceKind): Promise<TemplateRow[]> {
	if (!isServiceKind(kind)) return [];
	const r = await db
		.prepare(
			`SELECT position_id, needed, optional FROM band_templates
			 WHERE kind = ? AND archived_at IS NULL ORDER BY position_id`
		)
		.bind(kind)
		.all<{ position_id: string; needed: number; optional: number }>();
	const rows = r.results ?? [];
	if (!rows.length) return [...DEFAULT_TEMPLATES[kind]];
	return rows.map((t) => ({
		positionId: t.position_id,
		needed: t.needed,
		optional: !!t.optional
	}));
}

// ---------- the switch ----------

/** A plain 404 while the band rota is switched off: every band page and action starts here. */
export async function requireBandOn(db: D1Database): Promise<void> {
	if (!bandOn(await getHubSettings(db))) error(404, 'Not found');
}

// ---------- kind defaults (call time and rehearsal words) ----------

export interface KindDefaults {
	callTime: string;
	rehearsal: string;
}

export async function getKindDefaults(db: D1Database): Promise<Record<ServiceKind, KindDefaults>> {
	const out: Record<ServiceKind, KindDefaults> = {
		cont: { callTime: '', rehearsal: '' },
		trad: { callTime: '', rehearsal: '' },
		special: { callTime: '', rehearsal: '' }
	};
	const r = await db
		.prepare(`SELECT kind, call_time, rehearsal FROM band_kind_defaults`)
		.all<{ kind: string; call_time: string; rehearsal: string }>();
	for (const k of r.results ?? [])
		if (isServiceKind(k.kind)) out[k.kind] = { callTime: k.call_time, rehearsal: k.rehearsal };
	return out;
}

const clip = (v: string, n: number) => v.replace(/\s+/g, ' ').trim().slice(0, n);

export async function setKindDefaults(
	db: D1Database,
	i: { kind: ServiceKind; callTime: string; rehearsal: string; by: string; now?: Date }
): Promise<{ ok: boolean }> {
	if (!isServiceKind(i.kind)) return { ok: false };
	const at = (i.now ?? new Date()).toISOString();
	await db
		.prepare(
			`INSERT INTO band_kind_defaults (kind, call_time, rehearsal, updated_at, updated_by)
			 VALUES (?1, ?2, ?3, ?4, ?5)
			 ON CONFLICT (kind) DO UPDATE SET call_time = ?2, rehearsal = ?3, updated_at = ?4, updated_by = ?5`
		)
		.bind(i.kind, clip(i.callTime, 60), clip(i.rehearsal, 200), at, i.by)
		.run();
	await audit(db, i.by, 'band-defaults', { kind: i.kind });
	return { ok: true };
}

// ---------- services and seats ----------

export interface BandSeat {
	slotId: number;
	positionId: string;
	seat: number;
	/** A rota name, or '' for open. */
	person: string;
	version: number;
	optional: boolean;
}

export interface BandServiceView {
	key: string;
	serviceId: string;
	date: string;
	kind: ServiceKind;
	/** A special service's name; empty for Sundays. */
	name: string;
	needed: boolean;
	callTime: string;
	rehearsalAt: string;
	notes: string;
	version: number;
	seats: BandSeat[];
}

interface ServiceRow {
	service_key: string;
	service_id: string;
	date: string;
	kind: string;
	name: string;
	needed: number;
	call_time: string;
	rehearsal_at: string;
	notes: string;
	version: number;
}

/**
 * Make the band services for a span, lazily: one Contemporary and one Traditional service for each
 * AV Sunday, one for each special row, copied from the kind defaults, then the seats each one's
 * template makes (missing seats added, empty seats the template no longer has archived, a held
 * seat never touched). Idempotent; a leader opening the desk is what runs it.
 */
export async function ensureBandServices(
	db: D1Database,
	from: string,
	to: string,
	by: string,
	now: Date = new Date()
): Promise<void> {
	const at = now.toISOString();
	const [rows, defaults, stored] = await Promise.all([
		servicesInRange(db, from, to),
		getKindDefaults(db),
		db
			.prepare(`SELECT service_key FROM band_services WHERE date >= ?1 AND date <= ?2`)
			.bind(from, to)
			.all<{ service_key: string }>()
	]);
	const have = new Set((stored.results ?? []).map((s) => s.service_key));
	const make: D1PreparedStatement[] = [];
	for (const r of rows) {
		const kinds: { kind: ServiceKind; name: string; slug?: string }[] = r.special
			? [{ kind: 'special', name: clip(r.note || 'Special service', 60) }]
			: [
					{ kind: 'cont', name: '' },
					{ kind: 'trad', name: '' },
					// An added service: a special row keyed by its type, so a rename keeps it.
					...servicesOn(r.slots)
						.filter((s) => !isFirstService(s))
						.map((s) => ({
							kind: 'special' as const,
							name: clip(serviceName(s), 60),
							slug: serviceKeyOf(s)
						}))
				];
		for (const k of kinds) {
			const key = serviceKey(r.id, k.kind, k.slug ?? k.name);
			if (have.has(key)) continue;
			have.add(key);
			make.push(
				db
					.prepare(
						`INSERT OR IGNORE INTO band_services
						 (service_key, service_id, date, kind, name, needed, call_time, rehearsal_at, updated_at, updated_by)
						 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
					)
					.bind(
						key,
						r.id,
						r.date,
						k.kind,
						k.name,
						k.kind === 'cont' ? 1 : 0,
						defaults[k.kind].callTime,
						defaults[k.kind].rehearsal,
						at,
						by
					)
			);
		}
	}
	if (make.length) await db.batch(make);
	await syncSeats(db, from, to, by, at);
}

async function syncSeats(db: D1Database, from: string, to: string, by: string, at: string) {
	const [services, positions, templates, slots] = await Promise.all([
		db
			.prepare(
				`SELECT service_key, kind FROM band_services WHERE date >= ?1 AND date <= ?2 AND archived_at IS NULL`
			)
			.bind(from, to)
			.all<{ service_key: string; kind: string }>(),
		listPositions(db),
		Promise.all(
			(['cont', 'trad', 'special'] as const).map(
				async (k) => [k, await listTemplate(db, k)] as const
			)
		),
		db
			.prepare(
				`SELECT s.id, s.service_key, s.position_id, s.seat, s.person FROM band_slots s
				 JOIN band_services v ON v.service_key = s.service_key
				 WHERE v.date >= ?1 AND v.date <= ?2 AND s.archived_at IS NULL`
			)
			.bind(from, to)
			.all<{ id: number; service_key: string; position_id: string; seat: number; person: string }>()
	]);
	const tpl = new Map(templates);
	const seatsByKind = new Map([...tpl].map(([k, t]) => [k, seatsOf(t, positions)] as const));
	const live = new Map<string, { id: number; person: string }>();
	for (const s of slots.results ?? [])
		live.set(`${s.service_key}|${s.position_id}|${s.seat}`, { id: s.id, person: s.person });
	const stmts: D1PreparedStatement[] = [];
	for (const sv of services.results ?? []) {
		if (!isServiceKind(sv.kind)) continue;
		const want = seatsByKind.get(sv.kind) ?? [];
		const wanted = new Set<string>();
		for (const w of want) {
			const k = `${sv.service_key}|${w.positionId}|${w.seat}`;
			wanted.add(k);
			if (!live.has(k))
				stmts.push(
					db
						.prepare(
							`INSERT OR IGNORE INTO band_slots (service_key, position_id, seat, person, version, updated_at, updated_by)
							 VALUES (?1, ?2, ?3, '', 1, ?4, ?5)`
						)
						.bind(sv.service_key, w.positionId, w.seat, at, by)
				);
		}
		for (const [k, s] of live)
			if (k.startsWith(`${sv.service_key}|`) && !wanted.has(k) && s.person === '')
				stmts.push(
					db
						.prepare(
							`UPDATE band_slots SET archived_at = ?1, updated_at = ?1, updated_by = ?2
							 WHERE id = ?3 AND person = '' AND archived_at IS NULL`
						)
						.bind(at, by, s.id)
				);
	}
	if (stmts.length) await db.batch(stmts);
}

/** The band services in a span, each with its live seats in position order. */
/** A filled seat's answer: said yes, not answered yet, or can't make it (semantics.ts words). */
export type BandSeatState = 'confirmed' | 'not-yet' | 'cant';

/**
 * Each filled seat's state on these services (flow audit package 5, Worship 4), keyed
 * `serviceKey|positionId|seat`. Yes is the person's confirmation of the service (the rule
 * `mySundays` uses); "can't make it" is a decline of that very seat not taken back. Open seats are
 * left out.
 */
export async function bandSeatStates(
	db: D1Database,
	services: Pick<BandServiceView, 'key' | 'seats'>[]
): Promise<Record<string, BandSeatState>> {
	const keys = services.map((s) => s.key);
	if (!keys.length) return {};
	const marks = keys.map(() => '?').join(',');
	const [conf, dec] = await Promise.all([
		db
			.prepare(
				`SELECT service_key, rota FROM band_confirmations
				 WHERE archived_at IS NULL AND service_key IN (${marks})`
			)
			.bind(...keys)
			.all<{ service_key: string; rota: string }>(),
		db
			.prepare(
				`SELECT service_key, rota, position_id, seat FROM band_declines
				 WHERE archived_at IS NULL AND returned_at IS NULL AND service_key IN (${marks})`
			)
			.bind(...keys)
			.all<{ service_key: string; rota: string; position_id: string; seat: number }>()
	]);
	const yes = new Set((conf.results ?? []).map((r) => `${r.service_key}|${r.rota}`));
	const no = new Set(
		(dec.results ?? []).map((r) => `${r.service_key}|${r.position_id}|${r.seat}|${r.rota}`)
	);
	const out: Record<string, BandSeatState> = {};
	for (const s of services) {
		for (const x of s.seats) {
			if (!x.person) continue;
			const seat = `${s.key}|${x.positionId}|${x.seat}`;
			out[seat] = no.has(`${seat}|${x.person}`)
				? 'cant'
				: yes.has(`${s.key}|${x.person}`)
					? 'confirmed'
					: 'not-yet';
		}
	}
	return out;
}

/** The seats as the "Short:" count sees them: a "can't make it" seat is an open seat. */
export function seatsForShort(
	s: Pick<BandServiceView, 'key' | 'seats'>,
	states: Record<string, BandSeatState>
): { positionId: string; person: string }[] {
	return s.seats.map((x) => ({
		positionId: x.positionId,
		person: states[`${s.key}|${x.positionId}|${x.seat}`] === 'cant' ? '' : x.person
	}));
}

export async function listBandServices(
	db: D1Database,
	from: string,
	to: string
): Promise<BandServiceView[]> {
	const [svc, slots, positions, templates] = await Promise.all([
		db
			.prepare(
				`SELECT service_key, service_id, date, kind, name, needed, call_time, rehearsal_at, notes, version
				 FROM band_services WHERE date >= ?1 AND date <= ?2 AND archived_at IS NULL
				 ORDER BY date, CASE kind WHEN 'cont' THEN 0 WHEN 'trad' THEN 1 ELSE 2 END, name`
			)
			.bind(from, to)
			.all<ServiceRow>(),
		db
			.prepare(
				`SELECT s.id, s.service_key, s.position_id, s.seat, s.person, s.version FROM band_slots s
				 JOIN band_services v ON v.service_key = s.service_key
				 WHERE v.date >= ?1 AND v.date <= ?2 AND s.archived_at IS NULL`
			)
			.bind(from, to)
			.all<{
				id: number;
				service_key: string;
				position_id: string;
				seat: number;
				person: string;
				version: number;
			}>(),
		listPositions(db),
		Promise.all(
			(['cont', 'trad', 'special'] as const).map(
				async (k) => [k, await listTemplate(db, k)] as const
			)
		)
	]);
	const order = new Map(positions.map((p, i) => [p.id, i]));
	const optional = new Set<string>();
	for (const [k, t] of templates)
		for (const s of seatsOf(t, positions))
			if (s.optional) optional.add(`${k}|${s.positionId}|${s.seat}`);
	const byKey = new Map<string, BandSeat[]>();
	for (const s of slots.results ?? []) {
		// A seat of an archived position shows only while someone still holds it.
		if (!order.has(s.position_id) && !s.person) continue;
		const list = byKey.get(s.service_key) ?? [];
		list.push({
			slotId: s.id,
			positionId: s.position_id,
			seat: s.seat,
			person: s.person,
			version: s.version,
			optional: false
		});
		byKey.set(s.service_key, list);
	}
	return (svc.results ?? [])
		.filter((s) => isServiceKind(s.kind))
		.map((s) => {
			const kind = s.kind as ServiceKind;
			const seats = (byKey.get(s.service_key) ?? [])
				.map((x) => ({ ...x, optional: optional.has(`${kind}|${x.positionId}|${x.seat}`) }))
				.sort(
					(a, b) =>
						(order.get(a.positionId) ?? 999) - (order.get(b.positionId) ?? 999) || a.seat - b.seat
				);
			return {
				key: s.service_key,
				serviceId: s.service_id,
				date: s.date,
				kind,
				name: bandServiceName(s.service_key, s.name),
				needed: !!s.needed,
				callTime: s.call_time,
				rehearsalAt: s.rehearsal_at,
				notes: s.notes,
				version: s.version,
				seats
			};
		});
}

export type SlotResult =
	| { ok: true; slotId: number; was: string; person: string; version: number }
	| { ok: false; reason: 'stale' | 'no-seat' | 'not-member'; now?: string };

/**
 * Put a person in a seat, or clear it (`person` ''). One guarded UPDATE that names the person it
 * leaves (`expected`, '' for an open seat) and, when given, the row version the caller saw: a stale
 * answer changes nothing and says who holds it now. Only a live band member may be put in a seat.
 * Undo is this same call with `expected` the person just written and `person` the one before.
 * The history row carries words ("filled", "open"), the audit row ids only: never a name.
 */
export async function setBandSlot(
	db: D1Database,
	i: {
		serviceKey: string;
		positionId: string;
		seat: number;
		person: string;
		expected: string;
		version?: number;
		by: string;
		undo?: boolean;
		now?: Date;
	}
): Promise<SlotResult> {
	const person = i.person.trim();
	const expected = i.expected.trim();
	const at = (i.now ?? new Date()).toISOString();
	if (person) {
		const m = await db
			.prepare(`SELECT 1 AS x FROM band_members WHERE rota = ? AND archived_at IS NULL`)
			.bind(person)
			.first();
		if (!m) return { ok: false, reason: 'not-member' };
	}
	const res = await db
		.prepare(
			`UPDATE band_slots SET person = ?1, version = version + 1, updated_at = ?2, updated_by = ?3
			 WHERE service_key = ?4 AND position_id = ?5 AND seat = ?6 AND archived_at IS NULL
			   AND person = ?7 AND (?8 IS NULL OR version = ?8)`
		)
		.bind(person, at, i.by, i.serviceKey, i.positionId, i.seat, expected, i.version ?? null)
		.run();
	const row = await db
		.prepare(
			`SELECT id, person, version FROM band_slots
			 WHERE service_key = ? AND position_id = ? AND seat = ? AND archived_at IS NULL`
		)
		.bind(i.serviceKey, i.positionId, i.seat)
		.first<{ id: number; person: string; version: number }>();
	if (!(res.meta?.changes ?? 0)) {
		return row ? { ok: false, reason: 'stale', now: row.person } : { ok: false, reason: 'no-seat' };
	}
	const slotId = row?.id ?? 0;
	await db
		.prepare(
			`INSERT INTO band_history (service_key, slot_id, kind, was_value, now_value, at, changed_by)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
		)
		.bind(
			i.serviceKey,
			slotId,
			i.undo ? 'seat-undo' : 'seat',
			expected ? 'filled' : 'open',
			person ? 'filled' : 'open',
			at,
			i.by
		)
		.run();
	await audit(db, i.by, i.undo ? 'band-slot-undo' : 'band-slot', {
		service: i.serviceKey,
		slot: slotId,
		position: i.positionId,
		seat: i.seat
	});
	return { ok: true, slotId, was: expected, person, version: row?.version ?? 0 };
}

export type ServiceResult =
	{ ok: true; version: number } | { ok: false; reason: 'stale' | 'invalid' };

/**
 * Change a band service: whether the band is needed, its call time, rehearsal words and notes. One
 * guarded UPDATE on the version the caller saw; only the fields given change.
 */
export async function setBandService(
	db: D1Database,
	i: {
		serviceKey: string;
		version: number;
		needed?: boolean;
		callTime?: string;
		rehearsalAt?: string;
		notes?: string;
		by: string;
		now?: Date;
	}
): Promise<ServiceResult> {
	const at = (i.now ?? new Date()).toISOString();
	const res = await db
		.prepare(
			`UPDATE band_services SET
				needed = COALESCE(?1, needed), call_time = COALESCE(?2, call_time),
				rehearsal_at = COALESCE(?3, rehearsal_at), notes = COALESCE(?4, notes),
				version = version + 1, updated_at = ?5, updated_by = ?6
			 WHERE service_key = ?7 AND version = ?8 AND archived_at IS NULL`
		)
		.bind(
			i.needed === undefined ? null : i.needed ? 1 : 0,
			i.callTime === undefined ? null : clip(i.callTime, 60),
			i.rehearsalAt === undefined ? null : clip(i.rehearsalAt, 200),
			i.notes === undefined ? null : clip(i.notes, 400),
			at,
			i.by,
			i.serviceKey,
			i.version
		)
		.run();
	if (!(res.meta?.changes ?? 0)) return { ok: false, reason: 'stale' };
	const now = await db
		.prepare(`SELECT version FROM band_services WHERE service_key = ?`)
		.bind(i.serviceKey)
		.first<{ version: number }>();
	await db
		.prepare(
			`INSERT INTO band_history (service_key, slot_id, kind, was_value, now_value, at, changed_by)
			 VALUES (?1, NULL, 'service', '', ?2, ?3, ?4)`
		)
		.bind(
			i.serviceKey,
			i.needed === undefined ? 'details' : i.needed ? 'needed' : 'not needed',
			at,
			i.by
		)
		.run();
	await audit(db, i.by, 'band-service', { service: i.serviceKey });
	return { ok: true, version: now?.version ?? i.version + 1 };
}

// ---------- people and skills ----------

export interface BandPerson {
	rota: string;
	/** Roster full name; the Roster's own (a guest: the name on their sign-in). */
	full: string;
	/** First name and last initial, for lists. */
	label: string;
	/** First name only ("Worship team" for a guest with no name). */
	first: string;
	/** A worship person off the Roster, keyed `guest:<id>`. */
	guest: boolean;
	/** Private (`band.people` only): '' for anyone else. */
	email: string;
	since: string;
	maxPerMonth: string;
	services: string;
	note: string;
	onAv: boolean;
	skills: Record<string, SkillLevel>;
}

/** Live band members with their skills. Emails only when `withContact` (band.people). */
export async function listBandPeople(
	db: D1Database,
	opts: { withContact: boolean }
): Promise<{ members: BandPerson[]; others: string[] }> {
	const [members, people, skills] = await Promise.all([
		listBandMembers(db),
		listPeople(db),
		db
			.prepare(`SELECT rota, position_id, level FROM band_skills WHERE archived_at IS NULL`)
			.all<{ rota: string; position_id: string; level: string }>()
	]);
	const by = new Map(people.map((p) => [p.rota, p]));
	const names = await guestNames(
		db,
		members.map((m) => m.rota)
	);
	const emails = opts.withContact
		? await guestEmails(
				db,
				members.map((m) => m.rota)
			)
		: new Map();
	const sk = new Map<string, Record<string, SkillLevel>>();
	for (const s of skills.results ?? [])
		if (isSkillLevel(s.level))
			sk.set(s.rota, { ...(sk.get(s.rota) ?? {}), [s.position_id]: s.level });
	const live = new Set(members.map((m) => m.rota));
	return {
		members: members.map((m) => {
			const p = by.get(m.rota);
			const guest = isGuestKey(m.rota);
			return {
				rota: m.rota,
				// Leaders see the whole name (Nathan, 2026-12-14); members' pages use `first` and `label`.
				full: guest ? guestFull(names.get(m.rota)) : (p?.full ?? m.rota),
				label: bandShort(names, m.rota),
				first: bandFirst(names, m.rota),
				guest,
				email: opts.withContact ? (guest ? (emails.get(m.rota) ?? '') : (p?.email ?? '')) : '',
				since: m.since,
				maxPerMonth: m.maxPerMonth,
				services: m.services,
				note: m.note,
				onAv: p?.status === 'On rota',
				skills: sk.get(m.rota) ?? {}
			};
		}),
		others: people.filter((p) => !live.has(p.rota)).map((p) => p.rota)
	};
}

async function guestEmails(db: D1Database, keys: string[]): Promise<Map<string, string>> {
	const ids = new Map(keys.filter(isGuestKey).map((k) => [k.slice('guest:'.length), k]));
	const out = new Map<string, string>();
	if (!ids.size) return out;
	const r = await db
		.prepare(`SELECT id, email FROM "user" WHERE id IN (SELECT value FROM json_each(?))`)
		.bind(JSON.stringify([...ids.keys()]))
		.all<{ id: string; email: string | null }>()
		.then((x) => x.results ?? [])
		.catch(() => []);
	for (const u of r) if (ids.has(u.id)) out.set(ids.get(u.id)!, u.email ?? '');
	return out;
}

export interface BandGuestPick {
	/** Opaque key (`personKeyOf`), never the sign-in id. */
	key: string;
	label: string;
}

/** Worship people off the Roster a leader may add to the band: opaque keys, whole names. */
export async function bandGuestPicks(db: D1Database, salt: string): Promise<BandGuestPick[]> {
	const [people, state] = await Promise.all([listPeople(db), readBand(db)]);
	const guests = (await worshipGuests(db, people)).filter((g) => !state.members.has(g.key));
	return Promise.all(
		guests.map(async (g) => ({
			key: await personKeyOf(salt, g.key),
			label: g.full ?? g.name
		}))
	);
}

/**
 * The band person behind what a leader's form posted: an opaque guest key made by `bandGuestPicks`
 * (or the same key of a live guest member), else a Roster rota name as typed. Null when it names
 * nobody.
 */
export async function resolveBandPerson(
	db: D1Database,
	salt: string,
	posted: string
): Promise<string> {
	const k = posted.trim();
	if (!/^[0-9a-f]{20}$/.test(k)) return k;
	const [people, state] = await Promise.all([listPeople(db), readBand(db)]);
	const guests = await worshipGuests(db, people);
	const candidates = [...guests.map((g) => g.key), ...state.members].filter(isGuestKey);
	for (const c of candidates) if ((await personKeyOf(salt, c)) === k) return c;
	return '';
}

/** The most a month a member will serve: their band answer, else the Roster's, else 0 (none). */
export function memberMax(
	m: Pick<BandMember, 'maxPerMonth'>,
	roster?: Pick<Person, 'maxPerMonth'>
) {
	return bandMonthMax(m.maxPerMonth) || bandMonthMax(roster?.maxPerMonth ?? '');
}

/** Roster maximums for the people given (rota name to the Roster's "most a month"). */
export async function rosterMaxes(db: D1Database): Promise<Map<string, string>> {
	return new Map((await listPeople(db)).map((p) => [p.rota, p.maxPerMonth]));
}

export type SimpleResult =
	{ ok: true } | { ok: false; reason: 'stale' | 'invalid' | 'not-member' | 'in-use' };

const isLiveMember = async (db: D1Database, rota: string) =>
	!!(await db
		.prepare(`SELECT 1 AS x FROM band_members WHERE rota = ? AND archived_at IS NULL`)
		.bind(rota)
		.first());

/**
 * What a member plays and how well: `level` null takes the position off them. `expected` is the
 * level the caller saw (null for none); a stale answer changes nothing.
 */
export async function setBandSkill(
	db: D1Database,
	i: {
		rota: string;
		positionId: string;
		level: SkillLevel | null;
		expected: SkillLevel | null;
		by: string;
		now?: Date;
	}
): Promise<SimpleResult> {
	if (i.level !== null && !isSkillLevel(i.level)) return { ok: false, reason: 'invalid' };
	if (!(await isLiveMember(db, i.rota))) return { ok: false, reason: 'not-member' };
	const positions = await listPositions(db);
	if (!positions.some((p) => p.id === i.positionId)) return { ok: false, reason: 'invalid' };
	const at = (i.now ?? new Date()).toISOString();
	const cur = await db
		.prepare(
			`SELECT level FROM band_skills WHERE rota = ? AND position_id = ? AND archived_at IS NULL`
		)
		.bind(i.rota, i.positionId)
		.first<{ level: string }>();
	if ((cur?.level ?? null) !== i.expected) return { ok: false, reason: 'stale' };
	if (i.level === null) {
		await db
			.prepare(
				`UPDATE band_skills SET archived_at = ?1, updated_at = ?1, updated_by = ?2
				 WHERE rota = ?3 AND position_id = ?4 AND archived_at IS NULL`
			)
			.bind(at, i.by, i.rota, i.positionId)
			.run();
	} else {
		await db
			.prepare(
				`INSERT INTO band_skills (rota, position_id, level, updated_at, updated_by)
				 VALUES (?1, ?2, ?3, ?4, ?5)
				 ON CONFLICT (rota, position_id) DO UPDATE SET level = ?3, archived_at = NULL, updated_at = ?4, updated_by = ?5`
			)
			.bind(i.rota, i.positionId, i.level, at, i.by)
			.run();
	}
	await audit(db, i.by, 'band-skill', { rota: i.rota, position: i.positionId });
	return { ok: true };
}

/** A member's band answers: most a month, services and a short note. Never a contact. */
export async function setBandPrefs(
	db: D1Database,
	i: { rota: string; maxPerMonth: string; services: string; note: string; by: string; now?: Date }
): Promise<SimpleResult> {
	const max = i.maxPerMonth.trim();
	if (max && !/^[1-9]$/.test(max)) return { ok: false, reason: 'invalid' };
	const services = clip(i.services, 30);
	if (/[<>@\d]/.test(services)) return { ok: false, reason: 'invalid' };
	const at = (i.now ?? new Date()).toISOString();
	const res = await db
		.prepare(
			`UPDATE band_members SET max_per_month = ?1, services = ?2, note = ?3, updated_at = ?4, updated_by = ?5
			 WHERE rota = ?6 AND archived_at IS NULL`
		)
		.bind(max, services, clip(i.note, 200), at, i.by, i.rota)
		.run();
	if (!(res.meta?.changes ?? 0)) return { ok: false, reason: 'not-member' };
	await audit(db, i.by, 'band-prefs', { rota: i.rota });
	return { ok: true };
}

// ---------- positions and templates ----------

const slug = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 24);

async function upsertPosition(
	db: D1Database,
	p: { id: string; name: string; kind: PositionKind; sort: number; archived: boolean },
	by: string,
	at: string
) {
	await db
		.prepare(
			`INSERT INTO band_positions (id, name, kind, sort, archived_at, updated_at, updated_by)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
			 ON CONFLICT (id) DO UPDATE SET name = ?2, kind = ?3, sort = ?4, archived_at = ?5, updated_at = ?6, updated_by = ?7`
		)
		.bind(p.id, p.name, p.kind, p.sort, p.archived ? at : null, at, by)
		.run();
}

export type PositionResult =
	{ ok: true; id: string } | { ok: false; reason: 'invalid' | 'in-use' | 'not-found' };

/**
 * Add a position (no `id`) or change one (rename, new kind). Ids are permanent: a new one is made
 * from the name and never reused, a default's id never changes.
 */
export async function savePosition(
	db: D1Database,
	i: { id?: string; name: string; kind: string; by: string; now?: Date }
): Promise<PositionResult> {
	const name = clip(i.name, 40);
	if (name.length < 2 || /[<>@]/.test(name) || !isPositionKind(i.kind))
		return { ok: false, reason: 'invalid' };
	const at = (i.now ?? new Date()).toISOString();
	const live = await listPositions(db);
	if (i.id) {
		const cur = live.find((p) => p.id === i.id);
		if (!cur) return { ok: false, reason: 'not-found' };
		await upsertPosition(db, { ...cur, name, kind: i.kind, archived: false }, i.by, at);
		await audit(db, i.by, 'band-position', { id: i.id });
		return { ok: true, id: i.id };
	}
	const all = await db.prepare(`SELECT id FROM band_positions`).all<{ id: string }>();
	const taken = new Set([
		...(all.results ?? []).map((r) => r.id),
		...DEFAULT_POSITIONS.map((d) => d.id)
	]);
	const base = slug(name) || 'position';
	let id = base;
	for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
	const sort = Math.max(0, ...live.map((p) => p.sort)) + 10;
	await upsertPosition(db, { id, name, kind: i.kind, sort, archived: false }, i.by, at);
	await audit(db, i.by, 'band-position', { id });
	return { ok: true, id };
}

/** Put the live positions in the order given (ids not named keep their place after them). */
export async function reorderPositions(
	db: D1Database,
	ids: string[],
	by: string,
	now: Date = new Date()
): Promise<void> {
	const at = now.toISOString();
	const live = await listPositions(db);
	const byId = new Map(live.map((p) => [p.id, p]));
	const order = [...new Set(ids)].filter((id) => byId.has(id));
	for (const p of live) if (!order.includes(p.id)) order.push(p.id);
	for (const [n, id] of order.entries()) {
		const p = byId.get(id)!;
		if (p.sort !== (n + 1) * 10)
			await upsertPosition(db, { ...p, sort: (n + 1) * 10, archived: false }, by, at);
	}
	await audit(db, by, 'band-positions-order', { count: order.length });
}

/** Archive a position, refused while a coming seat of it is held (ids stay; seats keep their history). */
export async function archivePosition(
	db: D1Database,
	i: { id: string; today: string; by: string; now?: Date }
): Promise<PositionResult> {
	const live = await listPositions(db);
	const cur = live.find((p) => p.id === i.id);
	if (!cur) return { ok: false, reason: 'not-found' };
	const held = await db
		.prepare(
			`SELECT 1 AS x FROM band_slots s JOIN band_services v ON v.service_key = s.service_key
			 WHERE s.position_id = ?1 AND s.person != '' AND s.archived_at IS NULL AND v.date >= ?2 LIMIT 1`
		)
		.bind(i.id, i.today)
		.first();
	if (held) return { ok: false, reason: 'in-use' };
	await upsertPosition(db, { ...cur, archived: true }, i.by, (i.now ?? new Date()).toISOString());
	await audit(db, i.by, 'band-position-archive', { id: i.id });
	return { ok: true, id: i.id };
}

/**
 * Replace the usual band for a kind of service: one row per live position named (a count of 0 is a
 * stored "none"), rows for positions not named archived. A seat count is 0 to 8.
 */
export async function saveTemplate(
	db: D1Database,
	i: { kind: string; rows: TemplateRow[]; by: string; now?: Date }
): Promise<SimpleResult> {
	if (!isServiceKind(i.kind)) return { ok: false, reason: 'invalid' };
	const live = new Set((await listPositions(db)).map((p) => p.id));
	const rows = i.rows.filter((r) => live.has(r.positionId));
	if (rows.some((r) => !Number.isInteger(r.needed) || r.needed < 0 || r.needed > 8))
		return { ok: false, reason: 'invalid' };
	const at = (i.now ?? new Date()).toISOString();
	const stmts = rows.map((r) =>
		db
			.prepare(
				`INSERT INTO band_templates (kind, position_id, needed, optional, updated_at, updated_by)
				 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
				 ON CONFLICT (kind, position_id) DO UPDATE SET needed = ?3, optional = ?4, archived_at = NULL, updated_at = ?5, updated_by = ?6`
			)
			.bind(i.kind, r.positionId, r.needed, r.optional ? 1 : 0, at, i.by)
	);
	const named = rows.map((r) => r.positionId);
	stmts.push(
		db
			.prepare(
				`UPDATE band_templates SET archived_at = ?1, updated_at = ?1, updated_by = ?2
				 WHERE kind = ?3 AND archived_at IS NULL AND position_id NOT IN (SELECT value FROM json_each(?4))`
			)
			.bind(at, i.by, i.kind, JSON.stringify(named))
	);
	await db.batch(stmts);
	await audit(db, i.by, 'band-template', { kind: i.kind, rows: rows.length });
	return { ok: true };
}

// ---------- Needs you ----------

export interface BandQueueRow {
	date: string;
	kind: ServiceKind;
	name: string;
	words: string[];
}

/**
 * Services in the next three weeks that need the band and are still short: no worship leader or
 * short of the minimum. A Sunday nobody has opened yet counts as an empty Contemporary service.
 * Empty (and nothing read) while the switch is off or for anyone without `band.manage`.
 */
export async function bandForQueue(
	db: D1Database,
	canManage: boolean,
	today: string,
	until: string
): Promise<BandQueueRow[]> {
	if (!canManage || !bandOn(await getHubSettings(db))) return [];
	const [stored, rows, positions] = await Promise.all([
		listBandServices(db, today, until),
		servicesInRange(db, today, until),
		listPositions(db)
	]);
	const out: BandQueueRow[] = [];
	const have = new Set(stored.map((s) => s.key));
	// A "can't make it" counts as an open seat (flow audit package 5), as on the band desk.
	const states = await bandSeatStates(
		db,
		stored.filter((s) => s.needed)
	).catch(() => ({}) as Record<string, BandSeatState>);
	for (const s of stored) {
		if (!s.needed) continue;
		const w = serviceWarnings(seatsForShort(s, states), positions);
		if (w.length)
			out.push({ date: s.date, kind: s.kind, name: s.name, words: w.map((x) => x.word) });
	}
	for (const r of rows) {
		if (r.special || have.has(serviceKey(r.id, 'cont'))) continue;
		const w = serviceWarnings([], positions);
		out.push({ date: r.date, kind: 'cont', name: '', words: w.map((x) => x.word) });
	}
	return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- the month, for the monthly email ----------

export interface BandMonthSeat {
	date: string;
	service: string;
	position: string;
}

export interface BandMonth {
	/** Each person's seats in the span (a rota name to their seats, by date). Declined seats are not theirs to fill: they stay listed only while the person holds them. */
	seats: Map<string, BandMonthSeat[]>;
	/** Seats on needed services still open. Counts only. */
	open: number;
	/** Seats someone said they can't make, and how many of those another person now holds. */
	declined: number;
	covered: number;
}

/**
 * The band's month as counts and each person's own seats (band-mail.ts `band-monthly`). Reads
 * the services and seats in the span, plus the declines that name a seat in it. Never a name
 * beyond the holder's own row; the email shows each person only their own seats.
 */
export async function bandMonthSummary(
	db: D1Database,
	from: string,
	to: string
): Promise<BandMonth> {
	const [services, positions, dec] = await Promise.all([
		listBandServices(db, from, to),
		listPositions(db),
		db
			.prepare(
				`SELECT COUNT(*) AS total,
				        COALESCE(SUM(CASE WHEN s.person != '' AND s.person != d.rota THEN 1 ELSE 0 END), 0) AS covered
				 FROM band_declines d
				 JOIN band_services v ON v.service_key = d.service_key AND v.archived_at IS NULL
				 LEFT JOIN band_slots s ON s.service_key = d.service_key AND s.position_id = d.position_id
				      AND s.seat = d.seat AND s.archived_at IS NULL
				 WHERE d.archived_at IS NULL AND d.returned_at IS NULL AND v.date >= ?1 AND v.date <= ?2`
			)
			.bind(from, to)
			.first<{ total: number; covered: number }>()
	]);
	const names = new Map(positions.map((p) => [p.id, p.name]));
	const seats = new Map<string, BandMonthSeat[]>();
	let open = 0;
	for (const s of services) {
		if (!s.needed) continue;
		for (const x of s.seats) {
			if (!x.person) {
				if (!x.optional) open++;
				continue;
			}
			const list = seats.get(x.person) ?? [];
			list.push({
				date: s.date,
				service: s.name || SERVICE_KIND_LABELS[s.kind],
				position: names.get(x.positionId) ?? 'a seat'
			});
			seats.set(x.person, list);
		}
	}
	return { seats, open, declined: dec?.total ?? 0, covered: dec?.covered ?? 0 };
}

// ---------- the overlay ----------

/** A stamp of the tables and the switch: the pull rewrites the mirror when it moves. */
export async function bandStamp(db: D1Database, on: boolean): Promise<string> {
	if (!on) return '';
	const r = await db
		.prepare(`SELECT count(*) || ':' || ifnull(max(updated_at), '') AS stamp FROM band_members`)
		.first<{ stamp: string }>();
	return `band:${r?.stamp ?? ''}`;
}

/**
 * Lay the band membership over a snapshot's people (in place), beside `overlayCreative`: a live
 * member gets `bandRota`, everyone else has it removed. With the switch off nobody has it.
 */
export function overlayBand(snap: Snapshot, state: BandState, on: boolean): Snapshot {
	for (const p of snap.people as Person[]) {
		if (on && state.members.has(p.rota)) p.bandRota = true;
		else delete p.bandRota;
	}
	return snap;
}
