// D1 mirror of the rota Sheet. Schema: migrations/0001_rota.sql.
//
// upsertSnapshot replaces every mirrored table in one D1 batch (a single transaction),
// so readers never see half a sync. checklist_ticks, confirmations, daily_stats, enquiries and audit are app-owned and kept.

import { specialOver } from '#lib/service-day.js';
import { MIRROR_TABLES } from '../backup-format.js';
import {
	CREATIVE_SLOT_KEYS,
	LOG_KINDS,
	SERVICE_SLOT_KEYS,
	SLOT_COLUMNS,
	SLOT_KEYS,
	isCreativeSlot,
	type Checklist,
	type Choices,
	type CreativeSlotKey,
	type Person,
	type Service,
	type Setup,
	type SlotKey,
	type Snapshot,
	type Training
} from '#lib/rota-types.js';
import {
	allSlots,
	bySlot,
	extraSlots,
	isExtraSlot,
	isTeamSeat,
	partSeats,
	personIn,
	serviceSlots,
	slotsHeld,
	teamSeats
} from '#lib/slots.js';
import { seatWhere } from './av-seats-sql.js';
import { catalog } from '#lib/catalog.js';
import { hubAwayByRow } from '#lib/away-dates.js';
import { currentActor } from './actor.js';
import { liveAway } from './away-store.js';
import { orderChecklists, publishedChecklists } from './checklist-docs.js';

const SLOT_COLS = SLOT_KEYS.map((k) => SLOT_COLUMNS[k]);
const SERVICE_COLS = ['id', 'date', 'special', 'note', ...SLOT_COLS, 'standby', 'learning', 'sort'];
const DRAFT_COLS = [...SERVICE_COLS.slice(0, -1), 'away', 'sort'];
const PLACE_COLS = ['place_id', 'place_other'];
const PEOPLE_COLS = [
	'rota',
	'full',
	'status',
	'email',
	'services',
	'max_per_month',
	'best',
	'pref_never',
	'pref_not_running',
	'pref_with',
	'pref_not_with',
	'pref_fav',
	'until',
	'colour',
	'creative_rota',
	'band_rota',
	'guardian',
	'gets_rota',
	'sort'
];

function insert(db: D1Database, table: string, cols: string[], values: unknown[]) {
	const qs = cols.map(() => '?').join(', ');
	return db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${qs})`).bind(...values);
}

/** The mirror's `seats`: every seat past the fixed columns that is needed or filled. */
const seatsText = (s: Service) =>
	JSON.stringify(
		Object.fromEntries(
			[...extraSlots(s.slots), ...teamSeats(s)].sort(bySlot).map((k) => [k, personIn(s, k) ?? ''])
		)
	);

const teamSeatsText = (s: Service) =>
	teamSeats(s)
		.map((k) => `${k}=${personIn(s, k)}`)
		.join();

/** `seats` back into slot entries; a copy written before the column reads as none. */
function seatsOf(v: unknown): [string, string][] {
	try {
		const out = JSON.parse(String(v || '{}')) as Record<string, unknown>;
		return Object.entries(out).flatMap(([k, who]) =>
			isExtraSlot(k) && typeof who === 'string' ? [[k, who] as [string, string]] : []
		);
	} catch {
		return [];
	}
}

/** Every slot key either of two rows has. */
const slotsOfBoth = (a: Service, b: Service) => allSlots({ ...a.slots, ...b.slots }) as SlotKey[];

function serviceValues(s: Service, sort: number): unknown[] {
	return [
		s.id,
		s.date,
		s.special ? 1 : 0,
		s.note ?? '',
		// Photo and Video: NULL when the Sheet has no such column, '' when it has and nobody is on it.
		...SLOT_KEYS.map((k) => s.slots?.[k] ?? (isCreativeSlot(k) ? null : '')),
		s.standby ?? '',
		s.learning ?? '',
		sort
	];
}

export interface UpsertCounts {
	people: number;
	services: number;
	away: number;
	draft: number;
	training: number;
	checklists: number;
	logs: number;
	statements: number;
}

/** Replace the mirrored tables with the snapshot, in one batch. Ticks, confirmations and audit are kept. */
export async function upsertSnapshot(
	db: D1Database,
	snap: Snapshot,
	/** The Creative rota's stamp while it lives in the hub (creative-rota.ts), '' otherwise. */
	creativeStamp = ''
): Promise<UpsertCounts> {
	const st: D1PreparedStatement[] = [];
	for (const t of MIRROR_TABLES) {
		st.push(db.prepare(`DELETE FROM ${t}`));
	}

	snap.people.forEach((p, i) =>
		st.push(
			insert(db, 'people', PEOPLE_COLS, [
				p.rota,
				p.full ?? '',
				p.status ?? '',
				p.email ?? '',
				p.services ?? '',
				p.maxPerMonth ?? '',
				p.best ?? '',
				p.prefs?.never ?? '',
				p.prefs?.notRunning ?? '',
				p.prefs?.with ?? '',
				p.prefs?.notWith ?? '',
				p.prefs?.fav ?? '',
				p.until ?? null,
				p.colour ?? '',
				p.creativeRota ? 1 : 0,
				p.bandRota ? 1 : 0,
				p.guardian ?? '',
				p.getsRota === undefined ? null : p.getsRota ? 1 : 0,
				i
			])
		)
	);

	let away = 0;
	snap.services.forEach((s, i) => {
		st.push(
			insert(
				db,
				'services',
				[...SERVICE_COLS, ...PLACE_COLS, 'seats'],
				[...serviceValues(s, i), s.placeId ?? '', s.placeOther ?? '', seatsText(s)]
			)
		);
		for (const person of new Set((s.away ?? []).filter(Boolean))) {
			st.push(insert(db, 'away', ['service_id', 'person'], [s.id, person]));
			away++;
		}
	});

	(snap.draft ?? []).forEach((s, i) => {
		const v = serviceValues(s, i);
		st.push(insert(db, 'draft', DRAFT_COLS, [...v.slice(0, -1), JSON.stringify(s.away ?? []), i]));
	});

	(snap.training ?? []).forEach((t, i) =>
		st.push(
			insert(
				db,
				'training',
				['name', 'camera', 'sound', 'pro', 'stream', 'note', 'photo', 'video', 'sort'],
				[
					t.name,
					t.camera ?? '',
					t.sound ?? '',
					t.pro ?? '',
					t.stream ?? '',
					t.note ?? '',
					// NULL = the Training tab has no such column (contract 1.7)
					t.photo ?? null,
					t.video ?? null,
					i
				]
			)
		)
	);

	(snap.checklists ?? []).forEach((c, i) =>
		st.push(
			insert(
				db,
				'checklists',
				['service', 'role', 'minutes', 'steps', 'link', 'sort'],
				[c.service, c.role, c.minutes ?? null, JSON.stringify(c.steps ?? []), c.link ?? '', i]
			)
		)
	);

	let logs = 0;
	for (const kind of LOG_KINDS) {
		(snap.logs?.[kind] ?? []).forEach((entry, pos) => {
			st.push(insert(db, 'logs', ['kind', 'pos', 'data'], [kind, pos, JSON.stringify(entry)]));
			logs++;
		});
	}

	const meta: [string, string][] = [
		['contract', String(snap.contract)],
		['version', snap.version],
		['pulledAt', snap.pulledAt],
		['syncedAt', new Date().toISOString()],
		['setup', JSON.stringify(snap.setup ?? null)],
		['choices', JSON.stringify(snap.choices ?? null)],
		// Contract 1.7: which optional columns the Sheet has. Absent = none.
		['creativeSlots', JSON.stringify(snap.creativeSlots ?? [])],
		['trainingJobs', JSON.stringify(snap.trainingJobs ?? [])],
		// Contract 1.9: the Draft Rota's side facts. Absent = an older Sheet (null).
		['draftMeta', JSON.stringify(snap.draftMeta ?? null)],
		['mirrorShape', String(MIRROR_SHAPE)],
		['creativeStamp', creativeStamp]
	];
	for (const [k, v] of meta) st.push(insert(db, 'meta', ['key', 'value'], [k, v]));

	// The search index's rota rows are now stale (docs/SEARCH.md).
	st.push(
		db.prepare(
			`INSERT INTO search_changes (topic) VALUES ('rota')
			 ON CONFLICT (topic) DO UPDATE SET version = version + 1`
		)
	);
	await db.batch(st);
	return {
		people: snap.people.length,
		services: snap.services.length,
		away,
		draft: snap.draft?.length ?? 0,
		training: snap.training?.length ?? 0,
		checklists: snap.checklists?.length ?? 0,
		logs,
		statements: st.length
	};
}

// ---------- diff ----------

export interface SnapshotDiff {
	/** Service ids added, removed, or with any field changed. */
	services: { added: string[]; removed: string[]; changed: string[] };
	people: { added: string[]; removed: string[]; changed: string[] };
	/** Individual slot changes, for the audit trail and later "what changed" toasts. */
	slots: { id: string; slot: SlotKey; was: string; now: string }[];
	empty: boolean;
}

function keyed<T>(rows: T[], key: (r: T) => string) {
	return new Map(rows.map((r) => [key(r), r]));
}

function sameService(a: Service, b: Service): boolean {
	return (
		a.date === b.date &&
		!!a.special === !!b.special &&
		(a.note ?? '') === (b.note ?? '') &&
		(a.standby ?? '') === (b.standby ?? '') &&
		(a.learning ?? '') === (b.learning ?? '') &&
		// A seat one side does not have is not the same as an empty one.
		extraSlots(a.slots).join() === extraSlots(b.slots).join() &&
		teamSeatsText(a) === teamSeatsText(b) &&
		slotsOfBoth(a, b).every((k) => (a.slots[k] ?? '') === (b.slots[k] ?? '')) &&
		[...(a.away ?? [])].sort().join(',') === [...(b.away ?? [])].sort().join(',')
	);
}

/** What changed between the copy in D1 and a new snapshot. Pure. */
export function diffSnapshot(
	prev: { services: Service[]; people: Person[] },
	next: Snapshot
): SnapshotDiff {
	const a = keyed(prev.services, (s) => s.id);
	const b = keyed(next.services, (s) => s.id);
	const services = { added: [] as string[], removed: [] as string[], changed: [] as string[] };
	const slots: SnapshotDiff['slots'] = [];
	for (const [id, s] of b) {
		const old = a.get(id);
		if (!old) services.added.push(id);
		else if (!sameService(old, s)) {
			services.changed.push(id);
			for (const k of slotsOfBoth(old, s)) {
				const was = old.slots[k] ?? '';
				const now = s.slots[k] ?? '';
				if (was !== now) slots.push({ id, slot: k, was, now });
			}
		}
	}
	for (const id of a.keys()) if (!b.has(id)) services.removed.push(id);

	const pa = keyed(prev.people, (p) => p.rota);
	const pb = keyed(next.people, (p) => p.rota);
	const people = { added: [] as string[], removed: [] as string[], changed: [] as string[] };
	for (const [rota, p] of pb) {
		const old = pa.get(rota);
		if (!old) people.added.push(rota);
		else if (JSON.stringify(normPerson(old)) !== JSON.stringify(normPerson(p))) {
			people.changed.push(rota);
		}
	}
	for (const rota of pa.keys()) if (!pb.has(rota)) people.removed.push(rota);

	const empty =
		!services.added.length &&
		!services.removed.length &&
		!services.changed.length &&
		!people.added.length &&
		!people.removed.length &&
		!people.changed.length;
	return { services, people, slots, empty };
}

function normPerson(p: Person) {
	return [
		p.full,
		p.status,
		p.email,
		p.services,
		p.maxPerMonth,
		p.best,
		p.prefs?.never ?? '',
		p.prefs?.notRunning ?? '',
		p.prefs?.with ?? '',
		p.prefs?.notWith ?? '',
		p.prefs?.fav ?? '',
		p.until ?? null,
		p.colour,
		p.creativeRota ? 1 : 0,
		p.bandRota ? 1 : 0,
		p.guardian ?? '',
		p.getsRota === undefined ? '' : Number(p.getsRota)
	].map((v) => v ?? '');
}

// ---------- reads ----------

interface ServiceRow {
	id: string;
	date: string;
	special: number;
	note: string;
	standby: string;
	learning: string;
	[col: string]: unknown;
}

/** `keepTeams`: keep the places of teams added in the hub (the sync's copy; see `withTeamSeats`). */
function rowToService(r: ServiceRow, away: string[], keepTeams = false): Service {
	const slots: Record<string, string> = {};
	for (const k of SLOT_KEYS) {
		const v = r[SLOT_COLUMNS[k]];
		// Photo and Video stay out of `slots` when the Sheet has no such column (NULL).
		if (isCreativeSlot(k) && (v === null || v === undefined)) continue;
		slots[k] = String(v ?? '');
	}
	const extra = partSeats(seatsOf(r.seats));
	Object.assign(slots, extra.slots);
	return {
		id: r.id,
		date: r.date,
		special: !!r.special,
		note: r.note,
		...(r.place_id ? { placeId: String(r.place_id) } : {}),
		...(r.place_other ? { placeOther: String(r.place_other) } : {}),
		slots: slots as Service['slots'],
		...(keepTeams && extra.teamSlots ? { teamSlots: extra.teamSlots as Service['teamSlots'] } : {}),
		away,
		standby: r.standby,
		learning: r.learning
	};
}

async function withAway(db: D1Database, rows: ServiceRow[]): Promise<Service[]> {
	if (!rows.length) return [];
	const ids = rows.map((r) => r.id);
	// The Sheet's away rows and the hub's away dates for the same dates, read together: one
	// round trip of waiting, not two (docs/PERFORMANCE.md).
	const dates = rows.map((r) => r.date).sort();
	const [{ results }, live] = await Promise.all([
		db
			.prepare(
				`SELECT service_id, person FROM away WHERE service_id IN (SELECT value FROM json_each(?))`
			)
			.bind(JSON.stringify(ids))
			.all<{ service_id: string; person: string }>(),
		liveAway(db, { from: dates[0], to: dates[dates.length - 1] })
	]);
	const by = new Map<string, string[]>();
	for (const a of results) by.set(a.service_id, [...(by.get(a.service_id) ?? []), a.person]);
	return withHubAway(
		db,
		rows.map((r) => rowToService(r, by.get(r.id) ?? [])),
		live
	);
}

/**
 * The rota's own Away record for these rows, never joined with the hub's away dates: what a hub
 * save compares with to decide what `setAway` still has to say. Read from the rota master
 * (`av_sundays.away`), not the mirror: the mirror can lag a write, and a take-back that read it
 * once skipped the `setAway` and left the day away for good (flow audit 2026-12-11, package 2).
 * A row the master does not hold (an older test fixture) falls back to the mirror's `away`.
 */
export async function sheetAwayOf(db: D1Database, ids: string[]): Promise<Map<string, string[]>> {
	const by = new Map<string, string[]>();
	if (!ids.length) return by;
	const list = JSON.stringify(ids);
	const [master, mirror] = await Promise.all([
		db
			.prepare(
				`SELECT service_id, away FROM av_sundays WHERE service_id IN (SELECT value FROM json_each(?))`
			)
			.bind(list)
			.all<{ service_id: string; away: string }>(),
		db
			.prepare(
				`SELECT service_id, person FROM away WHERE service_id IN (SELECT value FROM json_each(?))`
			)
			.bind(list)
			.all<{ service_id: string; person: string }>()
	]);
	for (const r of master.results) by.set(r.service_id, r.away ? r.away.split(', ') : []);
	for (const a of mirror.results)
		if (!master.results.some((r) => r.service_id === a.service_id))
			by.set(a.service_id, [...(by.get(a.service_id) ?? []), a.person]);
	return by;
}

/** Rota names holding a job on one row. */
const holders = (s: Service) =>
	allSlots(s.slots)
		.map((k) => s.slots[k] ?? '')
		.filter(Boolean);

/**
 * The hub's own away dates join the rota's own record on every row a reader sees: someone away
 * in either place is away. The sync's own comparisons (currentCopy) never pass through here.
 */
async function withHubAway(
	db: D1Database,
	services: Service[],
	known: Awaited<ReturnType<typeof liveAway>> | null = null
): Promise<Service[]> {
	if (!services.length) return services;
	const dates = services.map((s) => s.date).sort();
	const live = known ?? (await liveAway(db, { from: dates[0], to: dates[dates.length - 1] }));
	if (!live.length) return services;
	const extra = hubAwayByRow(
		services.map((s) => ({ id: s.id, date: s.date, on: holders(s), away: s.away })),
		live
	);
	return services.map((s) => {
		const add = (extra.get(s.id) ?? []).filter((p) => !s.away.includes(p));
		return add.length ? { ...s, away: [...s.away, ...add] } : s;
	});
}

/** Row ids from `from` on that the hub marks `rota` away for. */
async function hubAwayIds(db: D1Database, rota: string, from: string): Promise<string[]> {
	const live = await liveAway(db, { person: rota, from });
	if (!live.length) return [];
	const { results } = await db
		.prepare(`SELECT * FROM services WHERE date >= ? ORDER BY date, sort`)
		.bind(from)
		.all<ServiceRow>();
	const rows = results.map((r) => rowToService(r, []));
	return [
		...hubAwayByRow(
			rows.map((s) => ({ id: s.id, date: s.date, on: holders(s), away: [] })),
			live
		).keys()
	];
}

/** Services with from <= date <= to (yyyy-MM-dd), in Sheet order. */
export async function servicesInRange(db: D1Database, from: string, to: string) {
	const { results } = await db
		.prepare(`SELECT * FROM services WHERE date >= ? AND date <= ? ORDER BY date, sort`)
		.bind(from, to)
		.all<ServiceRow>();
	return withAway(db, results);
}

export async function getService(db: D1Database, id: string): Promise<Service | null> {
	const row = await db.prepare(`SELECT * FROM services WHERE id = ?`).bind(id).first<ServiceRow>();
	return row ? (await withAway(db, [row]))[0] : null;
}

/**
 * These rows with the places of the teams added in the hub (`teamSlots`): the one way to get them.
 * Every other read leaves them out. Reads nothing while no job belongs to such a team.
 */
export async function withTeamSeats(db: D1Database, rows: readonly Service[]): Promise<Service[]> {
	if (!rows.length || !catalog().jobs.some((j) => isTeamSeat(`day:${j.key}:1`))) return [...rows];
	const { results } = await db
		.prepare(`SELECT id, seats FROM services WHERE id IN (SELECT value FROM json_each(?))`)
		.bind(JSON.stringify(rows.map((r) => r.id)))
		.all<{ id: string; seats: string }>();
	const by = new Map(results.map((r) => [r.id, partSeats(seatsOf(r.seats)).teamSlots]));
	return rows.map((r) => {
		const teamSlots = by.get(r.id) as Service['teamSlots'];
		return teamSlots ? { ...r, teamSlots } : r;
	});
}

export interface MySunday {
	service: Service;
	/** The job slots this person holds on that row. */
	jobs: SlotKey[];
	standby: boolean;
	learning: boolean;
	away: boolean;
}

/** A person's upcoming rows: anything they are on, standing by, learning or away for. */
export async function sundaysFor(
	db: D1Database,
	rota: string,
	from: string,
	limit = 12
): Promise<MySunday[]> {
	const slotMatch = SLOT_COLS.map((c) => `${c} = ?1`).join(' OR ');
	const { results } = await db
		.prepare(
			`SELECT * FROM services WHERE date >= ?2 AND (${slotMatch} OR standby = ?1 OR learning = ?1
				OR ${seatWhere('value = ?1')}
				OR id IN (SELECT service_id FROM away WHERE person = ?1)
				OR id IN (SELECT value FROM json_each(?4)))
			 ORDER BY date, sort LIMIT ?3`
		)
		.bind(rota, from, limit, JSON.stringify(await hubAwayIds(db, rota, from)))
		.all<ServiceRow>();
	const services = await withAway(db, results);
	return services.map((service) => ({
		service,
		jobs: slotsHeld(service.slots, rota, service.date),
		standby: service.standby === rota,
		learning: service.learning === rota,
		away: service.away.includes(rota)
	}));
}

export interface OpenSlot {
	id: string;
	date: string;
	special: boolean;
	/** The row's note: a special service's name and time are only here. */
	note: string;
	slot: SlotKey;
}

/** Slots still needed ('' in the Sheet) from `from` for `weeks` weeks. */
export async function openSlots(
	db: D1Database,
	from: string,
	weeks = 8,
	now = new Date()
): Promise<OpenSlot[]> {
	const to = addDays(from, weeks * 7 - 1);
	const { results } = await db
		.prepare(`SELECT * FROM services WHERE date >= ? AND date <= ? ORDER BY date, sort`)
		.bind(from, to)
		.all<ServiceRow>();
	const out: OpenSlot[] = [];
	for (const r of results) {
		// An empty Photo or Video is nobody doing it, not a gap; every other empty seat is one.
		const s = rowToService(r, []);
		if (specialOver(now, s)) continue;
		for (const k of serviceSlots(s.slots, s.date))
			if (s.slots[k] === '')
				out.push({ id: r.id, date: r.date, special: !!r.special, note: r.note, slot: k });
	}
	return out;
}

interface PersonRow {
	rota: string;
	full: string;
	status: string;
	email: string;
	services: string;
	max_per_month: string;
	best: string;
	pref_never: string;
	pref_not_running: string;
	pref_with: string;
	pref_not_with: string;
	pref_fav: string;
	until: string | null;
	colour: string;
	creative_rota?: number | null;
	band_rota?: number | null;
	guardian?: string | null;
	gets_rota?: number | null;
}

function rowToPerson(r: PersonRow): Person {
	return {
		rota: r.rota,
		full: r.full,
		status: r.status,
		email: r.email,
		services: r.services,
		maxPerMonth: r.max_per_month,
		best: r.best,
		prefs: {
			never: r.pref_never,
			notRunning: r.pref_not_running,
			with: r.pref_with,
			notWith: r.pref_not_with,
			fav: r.pref_fav
		},
		until: r.until,
		colour: r.colour,
		// Only a true one is set, so a Sheet without column S round-trips unchanged.
		...(r.creative_rota ? { creativeRota: true } : {}),
		...(r.band_rota ? { bandRota: true } : {}),
		// Roster T "Guardian" (contract 1.12): only when set, so older snapshots round-trip unchanged.
		...(r.guardian ? { guardian: r.guardian } : {}),
		...(r.gets_rota === 1 || r.gets_rota === 0 ? { getsRota: r.gets_rota === 1 } : {})
	};
}

export async function listPeople(db: D1Database): Promise<Person[]> {
	const { results } = await db.prepare(`SELECT * FROM people ORDER BY sort`).all<PersonRow>();
	return results.map(rowToPerson);
}

/** Roster person by rota name (case-insensitive): a linked child, whose own email is blank. */
export async function personByRota(db: D1Database, rota: string): Promise<Person | null> {
	const r = await db
		.prepare(`SELECT * FROM people WHERE lower(rota) = lower(?)`)
		.bind(rota.trim())
		.first<PersonRow>();
	return r ? rowToPerson(r) : null;
}

/** Roster person by email (case-insensitive), for sign-in. */
export async function personByEmail(db: D1Database, email: string): Promise<Person | null> {
	const r = await db
		.prepare(`SELECT * FROM people WHERE lower(email) = lower(?)`)
		.bind(email.trim())
		.first<PersonRow>();
	return r ? rowToPerson(r) : null;
}

export async function listTraining(db: D1Database): Promise<Training[]> {
	// Sorted here, not by SQL: an `ORDER BY sort` on this table made the local database take ~150ms
	// (a temp-file sort on Windows) for eleven rows, on every Academy and People page.
	// Two reads, never one `batch`: a batch is not kept between requests (timing.ts), and almost
	// every signed-in page asks for this list several times over.
	const [rows, marks] = await Promise.all([
		db
			.prepare(`SELECT name, camera, sound, pro, stream, note, photo, video, sort FROM training`)
			.all(),
		// Jobs added in the hub (`job_marks`), laid onto the same rows by job key.
		db.prepare(`SELECT job, name, value FROM job_marks`).all()
	]);
	const results = rows.results as (Record<string, string | null> & { sort: number })[];
	results.sort((a, b) => a.sort - b.sort);
	// Photo and Video are only on a row when the Training tab has the column (NULL otherwise).
	const out = results.map(({ photo, video, sort: _sort, ...t }) => ({
		...t,
		...(photo === null || photo === undefined ? {} : { photo }),
		...(video === null || video === undefined ? {} : { video })
	})) as unknown as Training[];
	const byName = new Map(out.map((t) => [t.name.trim(), t]));
	for (const m of marks.results as { job: string; name: string; value: string }[]) {
		const row = byName.get(m.name.trim());
		if (row) row[m.job] = m.value;
	}
	return out;
}

/** The marks for jobs added in the hub, read where they are kept: a member may have no training row. */
export async function addedMarks(db: D1Database): Promise<(job: string, full: string) => string> {
	const { results } = await db
		.prepare(`SELECT job, name, value FROM job_marks`)
		.all<{ job: string; name: string; value: string }>();
	const marks = new Map(results.map((m) => [`${m.job}|${m.name.trim()}`, m.value]));
	return (job, full) => marks.get(`${job}|${full.trim()}`) ?? '';
}

/**
 * Every checklist readers see: the published checklist documents
 * (src/lib/server/checklist-docs.ts), in slot order. The Sheet's Checklists tab is not read
 * here any more (2026-12-09): a slot with no published document has no checklist.
 */
export async function listChecklists(db: D1Database): Promise<Checklist[]> {
	return orderChecklists(await publishedChecklists(db));
}

/**
 * The shape of the D1 mirror. Raise it in the same change as a migration that makes the mirror
 * store a snapshot field it did not keep before (0131 creative_rota was the first, 0200 band_rota the latest): the next pull
 * then rewrites D1 even though the Sheet's version hash has not moved, so the new column fills.
 */
export const MIRROR_SHAPE = 5;

export interface Meta {
	contract: number;
	version: string;
	pulledAt: string;
	syncedAt: string;
	setup: Setup | null;
	choices: Choices | null;
	/** Contract 1.7: the whole-Sunday slots the Sheet has columns for (empty on an older Sheet). */
	creativeSlots: CreativeSlotKey[];
	/** Contract 1.7: the Training jobs the Training tab has columns for beyond the four (photo, video). */
	trainingJobs: CreativeSlotKey[];
	/** MIRROR_SHAPE when D1 was last written (1 before the field existed). */
	mirrorShape: number;
	/** The Creative rota's stamp when the mirror was written ('' while the Sheet holds it). */
	creativeStamp: string;
}

/** The photo / video entries of a stored JSON list; [] for anything else (an older sync stored none). */
function pickCreative(raw: string | undefined): CreativeSlotKey[] {
	try {
		const v = JSON.parse(raw ?? '[]') as unknown;
		return CREATIVE_SLOT_KEYS.filter((k) => Array.isArray(v) && v.includes(k));
	} catch {
		return [];
	}
}

/** Sync state and the Setup / choices blobs; null before the first sync. */
export async function getMeta(db: D1Database): Promise<Meta | null> {
	const { results } = await db
		.prepare(`SELECT key, value FROM meta`)
		.all<{ key: string; value: string }>();
	if (!results.length) return null;
	const m = Object.fromEntries(results.map((r) => [r.key, r.value]));
	return {
		contract: Number(m.contract),
		version: m.version ?? '',
		pulledAt: m.pulledAt ?? '',
		syncedAt: m.syncedAt ?? '',
		setup: m.setup ? (JSON.parse(m.setup) as Setup) : null,
		choices: m.choices ? (JSON.parse(m.choices) as Choices) : null,
		creativeSlots: pickCreative(m.creativeSlots),
		trainingJobs: pickCreative(m.trainingJobs),
		mirrorShape: Number(m.mirrorShape) || 1,
		creativeStamp: m.creativeStamp ?? ''
	};
}

/** Every service and person currently in D1, for diffing against a new snapshot. */
export async function currentCopy(
	db: D1Database
): Promise<{ services: Service[]; people: Person[] }> {
	const [s, a, p] = await db.batch([
		db.prepare(`SELECT * FROM services ORDER BY date, sort`),
		db.prepare(`SELECT service_id, person FROM away`),
		db.prepare(`SELECT * FROM people ORDER BY sort`)
	]);
	const by = new Map<string, string[]>();
	for (const r of a.results as { service_id: string; person: string }[]) {
		by.set(r.service_id, [...(by.get(r.service_id) ?? []), r.person]);
	}
	return {
		services: (s.results as ServiceRow[]).map((r) => rowToService(r, by.get(r.id) ?? [], true)),
		people: (p.results as PersonRow[]).map(rowToPerson)
	};
}

/**
 * The whole snapshot as the mirror holds it: what `upsertSnapshot` last wrote, read back field
 * for field, so writing it again changes nothing (keep `mirror-snapshot.spec.ts` green). The pull
 * starts from this instead of the Sheet once the hub is the master of both rotas (sync.ts
 * `pullBase`). Null before the first pull.
 */
export async function snapshotFromMirror(db: D1Database): Promise<Snapshot | null> {
	const [m, s, a, p, d, t, c, l] = await db.batch([
		db.prepare(`SELECT key, value FROM meta`),
		db.prepare(`SELECT * FROM services ORDER BY sort`),
		db.prepare(`SELECT service_id, person FROM away ORDER BY rowid`),
		db.prepare(`SELECT * FROM people ORDER BY sort`),
		db.prepare(`SELECT * FROM draft ORDER BY sort`),
		db.prepare(`SELECT * FROM training ORDER BY sort`),
		db.prepare(`SELECT * FROM checklists ORDER BY sort`),
		db.prepare(`SELECT kind, data FROM logs ORDER BY kind, pos`)
	]);
	const meta = Object.fromEntries(
		(m.results as { key: string; value: string }[]).map((r) => [r.key, r.value])
	);
	if (!meta.version) return null;
	const json = <T>(v: string | undefined, fallback: T): T => {
		try {
			return v === undefined ? fallback : ((JSON.parse(v) as T) ?? fallback);
		} catch {
			return fallback;
		}
	};
	const away = new Map<string, string[]>();
	for (const r of a.results as { service_id: string; person: string }[])
		away.set(r.service_id, [...(away.get(r.service_id) ?? []), r.person]);
	const logs: Snapshot['logs'] = {};
	for (const r of l.results as { kind: string; data: string }[]) {
		const kind = r.kind as keyof Snapshot['logs'];
		(logs[kind] ??= []).push(json<Record<string, string>>(r.data, {}));
	}
	const draftMeta = json<Snapshot['draftMeta'] | null>(meta.draftMeta, null);
	const creativeSlots = json<CreativeSlotKey[]>(meta.creativeSlots, []);
	const trainingJobs = json<Snapshot['trainingJobs']>(meta.trainingJobs, []);
	return {
		contract: Number(meta.contract),
		version: meta.version,
		pulledAt: meta.pulledAt ?? '',
		setup: json<Setup>(meta.setup, {
			services: [],
			swapDate: null,
			coordinators: '',
			specials: []
		}),
		choices: json<Choices>(meta.choices, {
			services: [],
			maxPerMonth: [],
			contact: [],
			training: [],
			slots: {}
		}),
		people: (p.results as PersonRow[]).map(rowToPerson),
		services: (s.results as ServiceRow[]).map((r) => rowToService(r, away.get(r.id) ?? [], true)),
		draft: (d.results as (ServiceRow & { away: string })[]).map((r) =>
			rowToService(r, json<string[]>(r.away, []), true)
		),
		// Photo and Video only when the Training tab has the column (NULL otherwise), as listTraining.
		training: (
			t.results as unknown as {
				name: string;
				camera: string;
				sound: string;
				pro: string;
				stream: string;
				note: string;
				photo: string | null;
				video: string | null;
			}[]
		).map((r) => ({
			name: r.name,
			camera: r.camera,
			sound: r.sound,
			pro: r.pro,
			stream: r.stream,
			...(r.photo === null || r.photo === undefined ? {} : { photo: r.photo }),
			...(r.video === null || r.video === undefined ? {} : { video: r.video }),
			note: r.note
		})),
		checklists: (
			c.results as {
				service: string;
				role: string;
				minutes: number | null;
				steps: string;
				link: string;
			}[]
		).map((r) => ({
			service: r.service,
			role: r.role,
			minutes: r.minutes,
			steps: json<string[]>(r.steps, []),
			link: r.link
		})),
		logs,
		...(draftMeta ? { draftMeta } : {}),
		...(creativeSlots.length ? { creativeSlots } : {}),
		...(trainingJobs?.length ? { trainingJobs } : {})
	};
}

// ---------- checklist ticks (app-owned) ----------

/** The tick key of a step: its id (a hub checklist), or its position (the Sheet's copy). */
export function stepKey(service: string, role: string, id: string | number): string {
	return `${service}|${role}|${id}`;
}

/** The id of step `i` of a checklist (see Checklist.ids). */
export function stepIdAt(c: Checklist, i: number): string {
	return c.ids?.[i] ?? String(i);
}

export async function ticksFor(
	db: D1Database,
	person: string,
	serviceId: string
): Promise<string[]> {
	const { results } = await db
		.prepare(`SELECT step FROM checklist_ticks WHERE person = ? AND service_id = ? AND ticked = 1`)
		.bind(person, serviceId)
		.all<{ step: string }>();
	return results.map((r) => r.step);
}

/**
 * One person's ticks on every service row dated `from` on, by service id: read beside their
 * Sundays instead of after them (docs/PERFORMANCE.md).
 */
export async function ticksFrom(
	db: D1Database,
	person: string,
	from: string
): Promise<Map<string, string[]>> {
	const { results } = await db
		.prepare(
			`SELECT service_id, step FROM checklist_ticks WHERE person = ? AND ticked = 1
			 AND service_id IN (SELECT id FROM services WHERE date >= ?)`
		)
		.bind(person, from)
		.all<{ service_id: string; step: string }>();
	const by = new Map<string, string[]>();
	for (const r of results) by.set(r.service_id, [...(by.get(r.service_id) ?? []), r.step]);
	return by;
}

export async function setTick(
	db: D1Database,
	person: string,
	serviceId: string,
	step: string,
	ticked: boolean
): Promise<void> {
	if (ticked) {
		await db
			.prepare(
				`INSERT INTO checklist_ticks (person, service_id, step, ticked_at) VALUES (?, ?, ?, ?)
				 ON CONFLICT (person, service_id, step) DO UPDATE SET ticked = 1, ticked_at = excluded.ticked_at
				 WHERE ticked = 0`
			)
			.bind(person, serviceId, step, new Date().toISOString())
			.run();
	} else {
		await db
			.prepare(`DELETE FROM checklist_ticks WHERE person = ? AND service_id = ? AND step = ?`)
			.bind(person, serviceId, step)
			.run();
	}
}

// ---------- sync checks ----------

/** A pull that read the Sheet, changed or not (pull_checks, migration 0060). Never throws. */
export async function recordCheck(db: D1Database, at = new Date()): Promise<void> {
	try {
		await db
			.prepare(
				`INSERT INTO pull_checks (id, checked_at) VALUES (1, ?)
				 ON CONFLICT (id) DO UPDATE SET checked_at = excluded.checked_at`
			)
			.bind(at.toISOString())
			.run();
	} catch (e) {
		console.error('record check failed', e);
	}
}

/** When the Sheet was last read successfully, '' if never recorded. */
export async function lastChecked(db: D1Database): Promise<string> {
	const r = await db
		.prepare(`SELECT checked_at FROM pull_checks WHERE id = 1`)
		.first<{ checked_at: string }>()
		.catch(() => null);
	return r?.checked_at ?? '';
}

// ---------- audit ----------

export async function audit(
	db: D1Database,
	who: string,
	action: string,
	detail: unknown = {}
): Promise<void> {
	await db
		.prepare(`INSERT INTO audit (at, who, action, detail, actor) VALUES (?, ?, ?, ?, ?)`)
		.bind(new Date().toISOString(), who, action, JSON.stringify(detail), currentActor())
		.run();
}

// ---------- dates ----------

/** yyyy-MM-dd plus n days (UTC arithmetic on a calendar date). */
export function addDays(iso: string, n: number): string {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

/** Today's date in the church's time zone, yyyy-MM-dd. */
export function todayIso(now = new Date(), timeZone = 'America/New_York'): string {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(now);
}
