// The AV rota in the hub (docs/REFERENCE.md "AV rota in the hub"). Tables: migrations 0192, 0195
// and 0197. The hub is the only master since 2026-12-08; the Sheet is retired (2026-12-09).
//
// This file is the ONLY writer of the `av_*` tables. `callAction` (sheet.ts) sends every AV write
// here (`hubAvAction`: one guarded write on `expected` plus the row version, an `av_history` row
// per field, the answer shapes the Sheet used), and the pull lays the tables over the mirror's
// snapshot (`overlayAv`) before the mirror is written, so no screen reads the tables directly.
// Archive, never delete. Never a phone or Roster notes.
//
// Who is on which job is one `assignments` row per job per service (migration 0222); `av_sundays`
// holds the day itself (its six job columns went in 0225). Rows are read here and put on the day
// under field names (`withSlots`): the old column names for the six old jobs, which history rows
// still use, else the slot key.
//
// The Draft Rota (`av_draft`): `setDraftCell` and `applyDraft` are answered from it here and the
// pull lays it over the snapshot (`overlayAvDraft`).
//
// `seedAv` and `seedAvDraft` fill the tables from a snapshot: only the dev and CI seed (sync.ts
// `pullBase`) and tests call them, never a live pull.
import {
	ADDED_SERVICE_KEY,
	SERVICE_KEYS,
	TYPE_JOB_MAX,
	jobRecord,
	type ServiceKey,
	type TypeJob,
	runsOn,
	typeJobsOn
} from '#lib/catalog.js';
import {
	bySlot,
	freeSeat,
	isExtraSlot,
	isSlotKey,
	openSeats,
	isTeamSeat,
	parseSlot,
	partSeats,
	seatGone,
	serviceSlots,
	servicesOn,
	slotKeyFor,
	trainingJobOf,
	type SeatPart
} from '#lib/slots.js';
import { CATALOG_LIMITS, readCatalog, readTypeJobs, retiredJob } from './catalog.js';
import { isDesk } from '#lib/team-pick.js';
import { addedJobTeams } from '#lib/team-reach.js';
import { addedTeamPeople, seatPool } from './added-team-people.js';
import { rotaSeats } from './av-seats-sql.js';
import { HELD_SQL, readRepeats, type RepeatRow } from './repeats.js';
import { isDay, isRule, namedDay, planRepeat, repeatNotes, ruleDates } from '#lib/repeat-rule.js';
import {
	NOT_NEEDED,
	SERVICE_SLOT_KEYS,
	type FixedSlotKey,
	type CreativeSlotKey,
	SLOT_COLUMNS,
	type Action,
	type ActionResult,
	type DraftMeta,
	type Person,
	type Service,
	type ServiceSlotKey,
	type Setup,
	type SlotKey,
	type Snapshot,
	type Training
} from '#lib/rota-types.js';
import { isLeaderTeam } from '#lib/capabilities.js';
import { scheduleName } from '#lib/roster-edit.js';
import { slotTeam } from '#lib/rota-teams.js';
import { pickList } from './creative-rota.js';
import { listPeople, listTraining, todayIso } from './db.js';
import type { HkPlan, HkState } from '#lib/rota-housekeeping.js';
import { startTime, timeMinutes } from '#lib/service-sort.js';
import { timeIn } from '#lib/special-services.js';
import { endOfNextYear } from '#lib/rota-housekeeping.js';

export const AV_AREAS = ['sundays', 'people', 'training', 'setup', 'specials'] as const;
export type AvArea = (typeof AV_AREAS)[number];

type Row = Record<string, string>;

const AV_JOBS = ['camera', 'sound', 'pro', 'stream'] as const;

interface Area {
	table: string;
	keys: string[];
	fields: string[];
	rows: (snap: Snapshot) => Row[];
}

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** Schedule H as stored: the names, trimmed, unique, sorted, joined by ", " ('' for nobody). */
export function awayText(names: readonly string[] | null | undefined): string {
	return [...new Set((names ?? []).map((n) => n.trim()).filter(Boolean))].sort().join(', ');
}
const awayList = (v: string) => (v ? v.split(', ') : []);

const AREAS: Record<AvArea, Area> = {
	sundays: {
		table: 'av_sundays',
		keys: ['service_id'],
		fields: [
			'date',
			'special',
			'note',
			...SERVICE_SLOT_KEYS.map((k) => SLOT_COLUMNS[k]),
			'standby',
			'learning',
			'away',
			'place_id',
			'place_other'
		],
		rows: (snap) =>
			snap.services.map((s) => ({
				service_id: s.id,
				date: s.date,
				special: s.special ? '1' : '0',
				note: text(s.note),
				...Object.fromEntries(SERVICE_SLOT_KEYS.map((k) => [SLOT_COLUMNS[k], text(s.slots?.[k])])),
				standby: text(s.standby),
				learning: text(s.learning),
				away: awayText(s.away),
				place_id: text(s.placeId),
				place_other: text(s.placeOther)
			}))
	},
	people: {
		table: 'av_people',
		keys: ['rota'],
		fields: [
			'full',
			'status',
			'until',
			'email',
			'services',
			'max_per_month',
			'best',
			'pref_never',
			'pref_not_running',
			'pref_with',
			'pref_not_with',
			'pref_fav',
			'guardian',
			'gets_rota'
		],
		rows: (snap) =>
			snap.people.map((p) => ({
				rota: p.rota,
				full: text(p.full),
				status: text(p.status),
				until: text(p.until),
				email: text(p.email),
				services: text(p.services),
				max_per_month: text(p.maxPerMonth),
				best: text(p.best),
				pref_never: text(p.prefs?.never),
				pref_not_running: text(p.prefs?.notRunning),
				pref_with: text(p.prefs?.with),
				pref_not_with: text(p.prefs?.notWith),
				pref_fav: text(p.prefs?.fav),
				guardian: text(p.guardian),
				gets_rota: p.getsRota === undefined ? '' : p.getsRota ? 'Yes' : 'No'
			}))
	},
	training: {
		table: 'av_training',
		keys: ['name', 'job'],
		fields: ['value'],
		rows: (snap) =>
			(snap.training ?? []).flatMap((t) =>
				AV_JOBS.map((job) => ({ name: t.name, job, value: text(t[job]) }))
			)
	},
	setup: {
		table: 'av_setup',
		keys: ['key'],
		fields: ['value'],
		rows: (snap) => [
			...(snap.setup.services ?? []).flatMap((s, i) => [
				{ key: `service${i + 1}Name`, value: text(s.name) },
				{ key: `service${i + 1}Short`, value: text(s.short) },
				{ key: `service${i + 1}Before`, value: text(s.before) },
				{ key: `service${i + 1}After`, value: text(s.after) }
			]),
			{ key: 'swapDate', value: text(snap.setup.swapDate) }
		]
	},
	specials: {
		table: 'av_specials',
		keys: ['service', 'when_text'],
		fields: ['times'],
		rows: (snap) =>
			(snap.setup.specials ?? []).map((s) => ({
				service: s.service,
				when_text: s.when,
				times: text(s.times)
			}))
	}
};

/** History names the field of these but never keeps the address. */
const PRIVATE_FIELDS = new Set(['email', 'guardian']);

const keyOf = (a: Area, row: Record<string, unknown>) =>
	JSON.stringify(a.keys.map((k) => text(row[k])));
const label = (a: Area, row: Row) => a.keys.map((k) => row[k]).join('|');

/** The snapshot's rows by key. A repeated key keeps its first row, so a second copy writes nothing. */
function sheetRows(a: Area, snap: Snapshot): Map<string, Row> {
	const out = new Map<string, Row>();
	for (const r of a.rows(snap)) if (!out.has(keyOf(a, r))) out.set(keyOf(a, r), r);
	return out;
}

async function hubRows(
	db: D1Database
): Promise<Record<AvArea, Map<string, Record<string, unknown>>>> {
	const results = await db.batch([
		...AV_AREAS.map((area) => db.prepare(`SELECT * FROM ${AREAS[area].table}`)),
		db.prepare(`SELECT service_id, slot, person FROM assignments WHERE ${rotaSeats()}`)
	]);
	const assigned = (results[AV_AREAS.length].results as Record<string, unknown>[]).map(strings);
	return Object.fromEntries(
		AV_AREAS.map((area, i) => {
			const rows = results[i].results as Record<string, unknown>[];
			if (area === 'sundays') withSlots(rows as Row[], assigned);
			return [area, new Map(rows.map((r) => [keyOf(AREAS[area], r), r]))];
		})
	) as Record<AvArea, Map<string, Record<string, unknown>>>;
}

export type AvCounts = Record<AvArea, number>;
const noCounts = (): AvCounts => ({ sundays: 0, people: 0, training: 0, setup: 0, specials: 0 });

/**
 * Copy the snapshot into the tables, writing only what differs, so running it on every pull is
 * cheap and a second run writes nothing. A row the Sheet no longer sends is archived, never
 * deleted. Each changed field, archive and return gets a history row in the same batch.
 * Returns how many rows were written per area.
 */
export async function seedAv(db: D1Database, snap: Snapshot, now = new Date()): Promise<AvCounts> {
	const at = now.toISOString();
	const have = await hubRows(db);
	const counts = noCounts();
	// Each group (a row and its history) stays in one batch.
	const groups: D1PreparedStatement[][] = [];

	for (const area of AV_AREAS) {
		const a = AREAS[area];
		const where = a.keys.map((k, i) => `${k} = ?${i + 1}`).join(' AND ');
		const history = (row: Row, field: string, was: string | null, is: string | null) =>
			db
				.prepare(
					`INSERT INTO av_history (at, who, source, area, row_key, field, old_value, new_value)
					 VALUES (?1, 'import', 'sheet', ?2, ?3, ?4, ?5, ?6)`
				)
				.bind(at, area, label(a, row), field, was, is);
		const sheet = sheetRows(a, snap);

		for (const [key, row] of sheet) {
			const was = have[area].get(key);
			if (!was) {
				const cols = [...a.keys, ...a.fields].filter((c) => !seatOf(area, c));
				const marks = cols.map((_, i) => `?${i + 1}`).join(', ');
				counts[area]++;
				groups.push([
					db
						.prepare(
							`INSERT INTO ${a.table} (${cols.join(', ')}, changed_at, changed_by)
							 VALUES (${marks}, ?${cols.length + 1}, 'import')`
						)
						.bind(...cols.map((c) => row[c]), at),
					...a.fields
						.filter((f) => seatOf(area, f))
						.map((f) => seatWrite(db, row.service_id, seatOf(area, f)!, row[f], at, 'import'))
				]);
				continue;
			}
			const changed = a.fields.filter((f) => text(was[f]) !== row[f]);
			const back = !!was.archived_at;
			if (!changed.length && !back) continue;
			const n = a.keys.length;
			const own = changed.filter((f) => !seatOf(area, f));
			const sets = own.map((f, i) => `${f} = ?${n + i + 2}`);
			counts[area]++;
			groups.push([
				db
					.prepare(
						`UPDATE ${a.table} SET ${[...sets, ''].join(', ')}archived_at = NULL,
						   version = version + 1, changed_at = ?${n + 1}, changed_by = 'import'
						 WHERE ${where}`
					)
					.bind(...a.keys.map((k) => row[k]), at, ...own.map((f) => row[f])),
				...changed
					.filter((f) => seatOf(area, f))
					.map((f) => seatWrite(db, row.service_id, seatOf(area, f)!, row[f], at, 'import')),
				...(back ? [history(row, 'archived', 'yes', 'no')] : []),
				...changed.map((f) =>
					PRIVATE_FIELDS.has(f)
						? history(row, f, null, null)
						: history(row, f, text(was[f]), row[f])
				)
			]);
		}

		for (const [key, was] of have[area]) {
			if (was.archived_at || sheet.has(key)) continue;
			const row = Object.fromEntries(a.keys.map((k) => [k, text(was[k])]));
			counts[area]++;
			groups.push([
				db
					.prepare(
						`UPDATE ${a.table} SET archived_at = ?${a.keys.length + 1}, version = version + 1,
						   changed_at = ?${a.keys.length + 1}, changed_by = 'import'
						 WHERE ${where}`
					)
					.bind(...a.keys.map((k) => row[k]), at),
				history(row, 'archived', 'no', 'yes')
			]);
		}
	}

	// D1 batches are one transaction each; a first import is years of Sundays, so chunk it.
	let batch: D1PreparedStatement[] = [];
	for (const g of groups) {
		if (batch.length && batch.length + g.length > 80) {
			await db.batch(batch);
			batch = [];
		}
		batch.push(...g);
	}
	if (batch.length) await db.batch(batch);
	return counts;
}

// ---------- step A2: the overlay (switch on) ----------

export interface AvState {
	sundays: Map<string, Row>;
	people: Map<string, Row>;
	/** `${name}|${job}` to the mark. */
	training: Map<string, string>;
	setup: Map<string, string>;
	specials: Row[];
	/** The two services' names from `service_types`, by key. */
	names: Map<string, string>;
}

const strings = (r: Record<string, unknown>): Row =>
	Object.fromEntries(Object.entries(r).map(([k, v]) => [k, text(v)]));

/**
 * Put each day's assignment rows on its row (in place), which is what the rest of this file reads:
 * the six old jobs under their old column names, every other seat under its slot key. A missing
 * row reads as '' for an old job and is no seat at all for any other.
 */
function withSlots(days: Row[], assigned: Row[]): Row[] {
	const by = new Map(assigned.map((a) => [`${a.service_id}|${a.slot}`, a.person]));
	for (const d of days)
		for (const k of SERVICE_SLOT_KEYS) d[SLOT_COLUMNS[k]] = by.get(`${d.service_id}|${k}`) ?? '';
	const byDay = new Map(days.map((d) => [d.service_id, d]));
	for (const a of assigned) {
		const d = byDay.get(a.service_id);
		if (d && isExtraSlot(a.slot)) d[a.slot] = a.person;
	}
	return days;
}

/** Every live row of the tables, for the overlay. Archived rows are left out. */
export async function readAv(db: D1Database): Promise<AvState> {
	const [sundays, people, training, setup, specials, types, assigned] = await db.batch(
		[
			`SELECT * FROM av_sundays WHERE archived_at IS NULL ORDER BY date, service_id`,
			`SELECT * FROM av_people WHERE archived_at IS NULL ORDER BY changed_at, rota`,
			`SELECT name, job, value FROM av_training WHERE archived_at IS NULL ORDER BY changed_at, name`,
			`SELECT key, value FROM av_setup WHERE archived_at IS NULL`,
			`SELECT * FROM av_specials WHERE archived_at IS NULL ORDER BY changed_at, service, when_text`,
			`SELECT key, name FROM service_types`,
			`SELECT service_id, slot, person FROM assignments WHERE ${rotaSeats()}`
		].map((sql) => db.prepare(sql))
	);
	const rows = (r: D1Result) => (r.results as Record<string, unknown>[]).map(strings);
	return {
		sundays: new Map(withSlots(rows(sundays), rows(assigned)).map((r) => [r.service_id, r])),
		people: new Map(rows(people).map((r) => [r.rota, r])),
		training: new Map(rows(training).map((r) => [`${r.name}|${r.job}`, r.value])),
		setup: new Map(rows(setup).map((r) => [r.key, r.value])),
		specials: rows(specials),
		names: new Map(rows(types).map((r) => [r.key, r.name]))
	};
}

/** A stamp of the tables: the pull rewrites the mirror when it moves, even if the Sheet has not. */
export async function avStamp(db: D1Database): Promise<string> {
	const r = await db
		.prepare(
			`SELECT ${AV_AREAS.map(
				(a) => `(SELECT count(*) || ':' || ifnull(max(changed_at), '') FROM ${AREAS[a].table})`
			).join(` || '|' || `)} || '|' ||
			(SELECT count(*) || ':' || ifnull(max(changed_at), '') FROM assignments WHERE ${rotaSeats()}) || '|' ||
			(SELECT ifnull(max(changed_at), '') FROM service_types) AS stamp`
		)
		.first<{ stamp: string }>();
	return `av:${r?.stamp ?? ''}`;
}

const NO_MARK = 'Not trained';
const ON_ROTA = 'On rota';
const trains = (mark: string | undefined) => /^train/i.test((mark ?? '').trim());

type AvJob = (typeof AV_JOBS)[number];

/** Every mark for one job, by full name: the four in `av_training`, Photo and Video in
 *  `creative_marks`, a job added in the hub in `job_marks`. */
async function marksFor(db: D1Database, job: string): Promise<Map<string, string>> {
	const sql = (AV_JOBS as readonly string[]).includes(job)
		? `SELECT name, value FROM av_training WHERE job = ? AND archived_at IS NULL`
		: job === 'photo' || job === 'video'
			? `SELECT name, value FROM creative_marks WHERE job = ?`
			: `SELECT name, value FROM job_marks WHERE job = ?`;
	const { results } = await db.prepare(sql).bind(job).all<{ name: string; value: string }>();
	return new Map(results.map((r) => [r.name.trim(), r.value]));
}

/** The Sheet's Lists rule for an AV job's pick list: "—", then (Roster order) everyone On rota,
 *  not past their last Sunday, whose Training mark for that job is Training or Trained. */
export function avPickList(
	people: readonly Person[],
	training: readonly Training[],
	job: AvJob,
	today: string
): string[] {
	const marks = new Map(training.map((t) => [t.name.trim(), t[job]]));
	return [
		NOT_NEEDED,
		...people
			.filter(
				(p) =>
					p.status === ON_ROTA &&
					(!p.until || p.until >= today) &&
					trains(marks.get((p.full ?? '').trim()))
			)
			.map((p) => p.rota)
	];
}

type Setter = <T extends object>(obj: T, key: keyof T, now: string, value: unknown) => boolean;

/** Change one field only when the table differs from it (compared as text). */
const setIfDifferent: Setter = (obj, key, now, value) => {
	if (text(obj[key]) === now) return false;
	(obj as Record<string, unknown>)[key as string] = value;
	return true;
};

const PREF_COLUMNS = [
	['never', 'pref_never'],
	['notRunning', 'pref_not_running'],
	['with', 'pref_with'],
	['notWith', 'pref_not_with'],
	['fav', 'pref_fav']
] as const;

function applyPerson(p: Person, r: Row): boolean {
	const set = setIfDifferent;
	let moved = false;
	for (const [key, col] of [
		['full', 'full'],
		['status', 'status'],
		['email', 'email'],
		['services', 'services'],
		['maxPerMonth', 'max_per_month'],
		['best', 'best']
	] as const)
		moved = set(p, key, r[col], r[col]) || moved;
	moved = set(p, 'until', r.until, r.until || null) || moved;
	if (text(p.guardian) !== r.guardian) {
		if (r.guardian) p.guardian = r.guardian;
		else delete p.guardian;
		moved = true;
	}
	// Roster D "Gets rota": 'Yes', 'No', or '' for never answered (the email then follows the rota).
	const gets = r.gets_rota === 'Yes' ? true : r.gets_rota === 'No' ? false : undefined;
	if (p.getsRota !== gets) {
		if (gets === undefined) delete p.getsRota;
		else p.getsRota = gets;
		moved = true;
	}
	p.prefs = p.prefs ?? { never: '', notRunning: '', with: '', notWith: '', fav: '' };
	for (const [key, col] of PREF_COLUMNS) moved = set(p.prefs, key, r[col], r[col]) || moved;
	return moved;
}

function applySunday(s: Service, r: Row) {
	const set = setIfDifferent;
	set(s, 'date', r.date, r.date);
	if ((s.special ? '1' : '0') !== r.special) s.special = r.special === '1';
	set(s, 'note', r.note, r.note);
	for (const k of SERVICE_SLOT_KEYS) set(s.slots, k, r[SLOT_COLUMNS[k]], r[SLOT_COLUMNS[k]]);
	// Every other seat the tables have; one the tables no longer have goes. A team added in the hub
	// has its own map, which no reader of `slots` sees.
	const { slots, teamSlots } = partSeats(Object.entries(r).filter(([k]) => isExtraSlot(k)));
	for (const k of Object.keys(s.slots) as SlotKey[])
		if (isExtraSlot(k) && slots[k] === undefined) delete s.slots[k];
	Object.assign(s.slots, slots);
	if (teamSlots) s.teamSlots = teamSlots;
	else delete s.teamSlots;
	set(s, 'standby', r.standby, r.standby);
	set(s, 'learning', r.learning, r.learning);
	if (text(s.placeId) !== text(r.place_id)) s.placeId = r.place_id || undefined;
	if (text(s.placeOther) !== text(r.place_other)) s.placeOther = r.place_other || undefined;
	if (awayText(s.away) !== text(r.away)) s.away = awayList(text(r.away));
}

/** Minutes past midnight a row starts: the time in a special's note, else its first service's. */
function rowStart(s: Service, setup: Setup): number {
	const times = s.special
		? [minutesOf(timeIn(s.note))]
		: servicesOn(s.slots, s.date).map((name) => timeMinutes(startTime(setup, name, s.date) ?? ''));
	return Math.min(24 * 60, ...times.map((t) => t ?? 24 * 60));
}

/** "5:00 pm" in minutes past midnight; null for ''. */
function minutesOf(time: string): number | null {
	const m = /^(\d+):(\d+) (am|pm)$/.exec(time);
	return m ? ((Number(m[1]) % 12) + (m[3] === 'pm' ? 12 : 0)) * 60 + Number(m[2]) : null;
}

/**
 * Lay the tables over a snapshot (in place) before it is written to the mirror, keeping the
 * Roster's order and colours: a field changes only where the tables differ, so a snapshot the
 * tables already match comes out unchanged. Rows the hub added (a new person, a special service)
 * join at the end (Sundays in date order); rows the hub archived leave. The pick lists are worked
 * out again only when a Roster or Training field moved. Photo and Video are left alone
 * (`overlayCreative` runs after this).
 */
export function overlayAv(snap: Snapshot, state: AvState, today: string): Snapshot {
	let moved = false;

	// Sundays.
	const seen = new Set<string>();
	const services: Service[] = [];
	for (const s of snap.services) {
		const r = state.sundays.get(s.id);
		if (!r) continue; // archived in the hub
		seen.add(s.id);
		applySunday(s, r);
		services.push(s);
	}
	const added: Service[] = [];
	for (const [id, r] of state.sundays) {
		if (seen.has(id)) continue;
		const s: Service = {
			id,
			date: r.date,
			special: r.special === '1',
			note: r.note,
			slots: Object.fromEntries(SERVICE_SLOT_KEYS.map((k) => [k, ''])) as Service['slots'],
			away: [],
			standby: '',
			learning: ''
		};
		applySunday(s, r);
		added.push(s);
	}
	// By date, then by start: one day can hold two specials, and one that was deleted and brought back
	// joins last. Stable, so rows that start together (or say no time) keep the order they had.
	const start = new Map([...services, ...added].map((s) => [s, rowStart(s, snap.setup)] as const));
	snap.services = [...start.keys()].sort(
		(a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || start.get(a)! - start.get(b)!
	);

	// The Roster.
	const known = new Set<string>();
	for (const p of snap.people) {
		known.add(p.rota);
		const r = state.people.get(p.rota);
		if (r) moved = applyPerson(p, r) || moved;
	}
	for (const [rota, r] of state.people) {
		if (known.has(rota)) continue;
		const p: Person = {
			rota,
			full: '',
			status: '',
			email: '',
			services: '',
			maxPerMonth: '',
			best: '',
			prefs: { never: '', notRunning: '', with: '', notWith: '', fav: '' },
			until: null,
			colour: ''
		};
		applyPerson(p, r);
		snap.people.push(p);
		moved = true;
	}

	// Training: the four AV marks only (Photo and Video are creative_marks).
	snap.training = snap.training ?? [];
	const names = new Set(snap.training.map((t) => t.name));
	for (const key of state.training.keys()) {
		const name = key.slice(0, key.lastIndexOf('|'));
		if (names.has(name)) continue;
		snap.training.push({
			name,
			camera: NO_MARK,
			sound: NO_MARK,
			pro: NO_MARK,
			stream: NO_MARK,
			note: ''
		});
		names.add(name);
		moved = true;
	}
	for (const t of snap.training) {
		for (const job of AV_JOBS) {
			const v = state.training.get(`${t.name}|${job}`);
			if (v !== undefined) moved = setIfDifferent(t, job, v, v) || moved;
		}
	}

	// Setup.
	(snap.setup.services ?? []).forEach((s, i) => {
		for (const [field, part] of [
			['short', 'Short'],
			['before', 'Before'],
			['after', 'After']
		] as const) {
			const v = state.setup.get(`service${i + 1}${part}`);
			if (v !== undefined) setIfDifferent(s, field, v, v);
		}
	});
	// The services' own words (Rota setup) win over Setup's old copy of them.
	// Setup's own two entries say which is which by the words they were first given, in either
	// order; the key stays with the entry from then on.
	const [first, second] = [1, 2].map((n) => state.setup.get(`service${n}Name`));
	const swapped = first === 'Contemporary' || second === 'Traditional';
	(snap.setup.services ?? []).forEach((s, i) => {
		const service = (i === 0) !== swapped ? 'Traditional' : 'Contemporary';
		const name = state.names.get(SERVICE_KEYS[service]) || s.name;
		if (name !== s.name) s.name = name;
		// The key is only needed once the words are no longer the service's own.
		if (s.key !== service && (s.key || name !== service)) s.key = service;
	});
	const swap = state.setup.get('swapDate');
	if (swap !== undefined && text(snap.setup.swapDate) !== swap) snap.setup.swapDate = swap || null;
	const specialKey = (s: { service: string; when: string }) => JSON.stringify([s.service, s.when]);
	const hubSpecials = new Map(
		state.specials.map((r) => [
			specialKey({ service: r.service, when: r.when_text }),
			{ service: r.service, when: r.when_text, times: r.times }
		])
	);
	snap.setup.specials = [
		...(snap.setup.specials ?? []).flatMap((s) => {
			const h = hubSpecials.get(specialKey(s));
			hubSpecials.delete(specialKey(s));
			if (!h) return [];
			if (s.times !== h.times) s.times = h.times;
			return [s];
		}),
		...hubSpecials.values()
	];

	if (moved && snap.choices) {
		snap.choices.slots = snap.choices.slots ?? {};
		for (const k of SERVICE_SLOT_KEYS)
			snap.choices.slots[k] = avPickList(
				snap.people,
				snap.training,
				trainingJobOf(k) as AvJob,
				today
			);
	}
	return snap;
}

// ---------- step A2: the one edit path (switch on) ----------

const HUB_VERSION = 'hub';
const ok = (extra: { rota?: string; ids?: string[] } = {}): ActionResult => ({
	ok: true,
	version: HUB_VERSION,
	...extra
});
const stale = (current: unknown): ActionResult => ({ ok: false, reason: 'stale', current });
const invalid = (message: string, field?: string): ActionResult => ({
	ok: false,
	reason: 'invalid',
	message,
	...(field ? { field } : {})
});
const notFound = (message: string): ActionResult => ({ ok: false, reason: 'not_found', message });
const busy = (): ActionResult => ({
	ok: false,
	reason: 'locked',
	message: 'The rota is busy, try again.'
});

/** A seat this file writes: every one but Photo and Video's own two (creative-rota.ts). */
const isAvSlot = (k: string): k is SlotKey => isSlotKey(k) && k !== 'photo' && k !== 'video';
/** Where a seat sits on a row read from the tables: the old column name, else the key. */
const colOf = (k: string): string =>
	(SERVICE_SLOT_KEYS as readonly string[]).includes(k) ? SLOT_COLUMNS[k as ServiceSlotKey] : k;
const SLOT_OF_COLUMN = new Map<string, string>(SERVICE_SLOT_KEYS.map((k) => [SLOT_COLUMNS[k], k]));
/** The seat a changed field means, or undefined for a field of the day row. */
const slotOfField = (f: string) => SLOT_OF_COLUMN.get(f) ?? (isExtraSlot(f) ? f : undefined);
const seatOf = (area: AvArea, f: string) => (area === 'sundays' ? slotOfField(f) : undefined);

/** Put a person in a seat, making the row when the date has none yet. */
function seatWrite(
	db: D1Database,
	id: string,
	slot: string,
	person: string,
	at: string,
	by: string
): D1PreparedStatement {
	return db
		.prepare(
			`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
			 VALUES (?1, ?2, ?3, ?4, ?5)
			 ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
			   version = version + 1, changed_at = excluded.changed_at, changed_by = excluded.changed_by`
		)
		.bind(id, slot, person, at, by);
}
const isAvJob = (k: string): k is AvJob => (AV_JOBS as readonly string[]).includes(k);

/**
 * True for the writes the hub answers itself. Photo and Video (slots,
 * marks, Creative rota membership) stay creative-rota.ts's. The Draft Rota is the hub's
 * (`av_draft`): `setDraftCell` and `applyDraft` are answered here, and `fillDraft` is refused
 * (the draft helper's suggestions replace the Sheet's planner). Mail and form actions are not
 * rota writes.
 */
export function isAvAction(a: Action): boolean {
	switch (a.action) {
		case 'setSlot':
			return isAvSlot(a.slot);
		case 'setTraining':
			// Photo and Video's marks are creative-rota.ts's.
			return a.job !== 'photo' && a.job !== 'video';
		case 'setRosterField':
			return a.field !== 'creativeRota';
		case 'addSeat':
		case 'setNote':
		case 'setStandby':
		case 'setLearning':
		case 'setAway':
		case 'cantMakeIt':
		case 'setMyWishes':
		case 'addRosterPerson':
		case 'setSetupValue':
		case 'addSpecialService':
		case 'addServiceDates':
		case 'addRepeat':
		case 'stopRepeat':
		case 'setSpecialOff':
		case 'setDraftCell':
		case 'applyDraft':
		case 'fillDraft':
		case 'checkIn':
		case 'trainingUpdate':
		case 'reportProblem':
			return true;
		default:
			return false;
	}
}

export interface Ctx {
	db: D1Database;
	at: string;
	by: string;
	today: string;
	/** 'system' for the housekeeping job; a person's write is 'hub'. */
	source?: 'system';
}

/** A history row. Email and guardian values are never kept. */
export function historyRow(
	c: Ctx,
	area: AvArea,
	rowKey: string,
	field: string,
	was: string | null,
	is: string | null
) {
	const hide = PRIVATE_FIELDS.has(field);
	return c.db
		.prepare(
			`INSERT INTO av_history (at, who, source, area, row_key, field, old_value, new_value)
			 VALUES (?1, ?2, ?8, ?3, ?4, ?5, ?6, ?7)`
		)
		.bind(c.at, c.by, area, rowKey, field, hide ? null : was, hide ? null : is, c.source ?? 'hub');
}

type Got = { row: Row; version: number } | null;

/**
 * One guarded write of one row: the fields change only if the row still has the version that
 * was read (one UPDATE), then each changed field gets a history row. False when someone else
 * wrote first: nothing is written then.
 */
async function guardedUpdate(
	c: Ctx,
	area: AvArea,
	keys: Record<string, string>,
	version: number,
	was: Row,
	changes: Row
): Promise<boolean> {
	const a = AREAS[area];
	// A seat the row does not have yet is a change even when it is added empty.
	const fields = Object.keys(changes).filter(
		(f) => was[f] === undefined || text(was[f]) !== changes[f]
	);
	if (!fields.length) return true;
	const keyCols = Object.keys(keys);
	const n = keyCols.length;
	const where = keyCols.map((k, i) => `${k} = ?${i + 1}`).join(' AND ');
	// A Sunday's jobs are assignment rows, written under the day row's version.
	const slotOf = (f: string) => seatOf(area, f);
	const own = fields.filter((f) => !slotOf(f));
	const update = c.db
		.prepare(
			`UPDATE ${a.table} SET ${own.map((f, i) => `${f} = ?${n + 4 + i}, `).join('')}version = version + 1,
			   changed_at = ?${n + 2}, changed_by = ?${n + 3}
			 WHERE ${where} AND version = ?${n + 1} AND archived_at IS NULL`
		)
		.bind(...keyCols.map((k) => keys[k]), version, c.at, c.by, ...own.map((f) => changes[f]));
	// One batch, so one transaction: the jobs first, each only while the day is still as read, and
	// the day's version last. All of it is written, or none.
	const jobs = fields
		.filter((f) => slotOf(f))
		.map((f) =>
			c.db
				.prepare(
					`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
					 SELECT ?1, ?3, ?4, ?5, ?6 WHERE EXISTS
					   (SELECT 1 FROM av_sundays WHERE service_id = ?1 AND version = ?2 AND archived_at IS NULL)
					 ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person,
					   version = version + 1, changed_at = excluded.changed_at, changed_by = excluded.changed_by`
				)
				.bind(keys.service_id, version, slotOf(f)!, changes[f], c.at, c.by)
		);
	const results = await c.db.batch([...jobs, update]);
	if (!results[results.length - 1].meta.changes) return false;
	const rowKey = keyCols.map((k) => keys[k]).join('|');
	await c.db.batch(fields.map((f) => historyRow(c, area, rowKey, f, text(was[f]), changes[f])));
	return true;
}

/** A new row (with an 'added' history row), or false when the key is already there. A day's
 *  seats go in with it, in the same transaction. */
async function insertRow(c: Ctx, area: AvArea, row: Row, keyCols: string[]): Promise<boolean> {
	const [res] = await c.db.batch(rowStatements(c, area, row, keyCols));
	if (!res.meta.changes) return false;
	await c.db.batch([
		historyRow(c, area, keyCols.map((k) => row[k]).join('|'), 'added', null, 'yes')
	]);
	return true;
}

/** The statements that add a row and its seats; the first one changes nothing if the key is there. */
function rowStatements(c: Ctx, area: AvArea, row: Row, keyCols: string[]): D1PreparedStatement[] {
	const a = AREAS[area];
	const cols = [...keyCols, ...a.fields.filter((f) => f in row && !seatOf(area, f))];
	const insert = c.db
		.prepare(
			`INSERT INTO ${a.table} (${cols.join(', ')}, changed_at, changed_by)
			 VALUES (${cols.map((_, i) => `?${i + 1}`).join(', ')}, ?${cols.length + 1}, ?${cols.length + 2})
			 ON CONFLICT DO NOTHING`
		)
		.bind(...cols.map((k) => row[k]), c.at, c.by);
	// A seat is written only while the day is the one this batch has just made.
	const seats = Object.keys(row)
		.filter((f) => seatOf(area, f))
		.map((f) =>
			c.db
				.prepare(
					`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
					 SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM av_sundays
					   WHERE service_id = ?1 AND version = 1 AND changed_at = ?4 AND changed_by = ?5)`
				)
				.bind(row.service_id, seatOf(area, f)!, row[f], c.at, c.by)
		);
	return [insert, ...seats];
}

async function readOne(c: Ctx, sql: string, ...bind: string[]): Promise<Got> {
	const r = await c.db
		.prepare(sql)
		.bind(...bind)
		.first<Record<string, unknown>>();
	return r ? { row: strings(r), version: Number(r.version) } : null;
}
/** A live Sunday with its jobs, read together so the version matches them. */
async function sundayRow(c: Ctx, id: string): Promise<Got> {
	const [day, assigned] = await c.db.batch<Record<string, unknown>>([
		c.db.prepare(`SELECT * FROM av_sundays WHERE service_id = ? AND archived_at IS NULL`).bind(id),
		c.db
			.prepare(
				`SELECT service_id, slot, person FROM assignments WHERE service_id = ? AND ${rotaSeats()}`
			)
			.bind(id)
	]);
	const r = day.results[0];
	if (!r) return null;
	const [row] = withSlots([strings(r)], assigned.results.map(strings));
	return { row, version: Number(r.version) };
}
const personRow = (c: Ctx, rota: string) =>
	readOne(c, `SELECT * FROM av_people WHERE rota = ? AND archived_at IS NULL`, rota);

async function livePeople(c: Ctx): Promise<Row[]> {
	const { results } = await c.db
		.prepare(`SELECT * FROM av_people WHERE archived_at IS NULL`)
		.all<Record<string, unknown>>();
	return results.map(strings);
}

const serving = (c: Ctx, p: Row) => p.status === ON_ROTA && (!p.until || p.until >= c.today);

/** The Sheet's choices for a Schedule cell, worked out from the tables. */
async function allowedFor(c: Ctx, cell: string): Promise<string[]> {
	const people = (await livePeople(c)).filter((p) => serving(c, p));
	if (cell === 'standby') return [NOT_NEEDED, ...people.map((p) => p.rota)];
	if (cell === 'learning') {
		// Someone on the Creative rota only may learn a job too.
		const creative = (await listPeople(c.db)).filter((p) => p.creativeRota).map((p) => p.rota);
		return [NOT_NEEDED, ...new Set([...people.map((p) => p.rota), ...creative])];
	}
	const team = slotTeam(cell);
	if (!isDesk(team)) {
		// A team added in the hub: its own people (Roles) who are trained for the job, whatever the
		// Roster says of the AV or Creative rota.
		if (!addedJobTeams().includes(team)) return [NOT_NEEDED];
		const [members, marks, all] = await Promise.all([
			addedTeamPeople(c.db, [team]),
			marksFor(c.db, trainingJobOf(cell)),
			listPeople(c.db)
		]);
		return [NOT_NEEDED, ...seatPool(all, members[team], marks, c.today).can.map((p) => p.rota)];
	}
	if (team === 'creative') {
		// A second Photo, or a Creative job added in the hub, follows Photo's rule, not the AV one.
		const [all, marked] = await Promise.all([listPeople(c.db), listTraining(c.db)]);
		return pickList(all, marked, trainingJobOf(cell) as CreativeSlotKey);
	}
	const marks = await marksFor(c.db, trainingJobOf(cell));
	return [NOT_NEEDED, ...people.filter((p) => trains(marks.get(p.full.trim()))).map((p) => p.rota)];
}

/**
 * Read, change, guarded write; read again once if another write got in first, so `expected`
 * decides on the fresh row. `change` returns the fields to write, or a refusal.
 */
async function retryRow(
	read: () => Promise<Got>,
	missing: string,
	change: (row: Row) => Row | ActionResult,
	write: (row: Row, version: number, changes: Row) => Promise<boolean>
): Promise<ActionResult> {
	for (let tries = 0; tries < 2; tries++) {
		const got = await read();
		if (!got) return notFound(missing);
		const changes = change(got.row);
		if (typeof changes.ok === 'boolean') return changes as ActionResult;
		if (await write(got.row, got.version, changes as Row)) return ok();
	}
	return busy();
}

const sundayWrite = (c: Ctx, id: string) => (row: Row, v: number, ch: Row) =>
	guardedUpdate(c, 'sundays', { service_id: id }, v, row, ch);

/** Said to a press from a page opened before the service was deleted. */
const SERVICE_GONE_WORDS = 'That service has been deleted from this date. Open the page again.';

/** One Schedule cell (a job, the note, Standby or Learning), guarded by `expected` and the row version. */
async function setCell(
	c: Ctx,
	id: string,
	cell: SlotKey | 'note' | 'standby' | 'learning',
	raw: string,
	expected: string | undefined
): Promise<ActionResult> {
	const col = isAvSlot(cell) ? colOf(cell) : cell;
	const value = String(raw ?? '').trim();
	if (cell === 'note') {
		if (value.length > 300) return invalid('A note is at most 300 characters.');
	} else if (value && !(await allowedFor(c, cell)).includes(value))
		return invalid(`${value} is not on the list for that job`);
	const retired = value && isAvSlot(cell) ? await retiredJob(c.db, trainingJobOf(cell)) : null;
	return retryRow(
		() => sundayRow(c, id),
		'That Sunday is not on the rota.',
		(row) => {
			// Only a seat the date has can be filled; `addSeat` makes one.
			if (row[col] === undefined) return notFound('That job is not on that date.');
			if (isAvSlot(cell) && seatGone(cell, row as never)) return notFound(SERVICE_GONE_WORDS);
			if (retired && value !== NOT_NEEDED && row.date > retired.on)
				return invalid(`${retired.name} is no longer used. Bring it back in Rota setup first.`);
			return expected !== undefined && expected.trim() !== row[col]
				? stale(row[col])
				: { [col]: value };
		},
		sundayWrite(c, id)
	);
}

/** One more seat of a job on one date: the lowest number it does not have, empty. */
async function addSeatHub(
	c: Ctx,
	a: Extract<Action, { action: 'addSeat' }>
): Promise<ActionResult> {
	const job = jobRecord(a.job);
	const known = await c.db
		.prepare(
			`SELECT j.team, j.day_wide, j.retired_at, t.each_service FROM jobs j
			 LEFT JOIN teams t ON t.key = j.team WHERE j.key = ?`
		)
		.bind(a.job)
		.first<{
			team: string;
			day_wide: number;
			retired_at: string | null;
			each_service: number | null;
		}>();
	if (!known || known.retired_at || !(isDesk(known.team) || addedJobTeams().includes(known.team)))
		return invalid('Pick a job from the list.');
	const part = a.part;
	const service =
		part === 'trad' ||
		part === 'cont' ||
		(ADDED_SERVICE_KEY.test(part) &&
			(await c.db
				.prepare(`SELECT 1 FROM service_types WHERE key = ? AND retired_at IS NULL`)
				.bind(part)
				.first()));
	// Photo and Video can be for one service while Creative has different people at each.
	const perService = known.each_service === 1 && (a.job === 'photo' || a.job === 'video');
	const fits = part === 'day' ? !!known.day_wide : service && (!known.day_wide || perService);
	if (!fits)
		return invalid(
			known.day_wide
				? `${job?.name ?? 'That job'} is for the whole day.`
				: 'Pick which service it is for.'
		);
	return retryRow(
		() => sundayRow(c, a.id),
		'That Sunday is not on the rota.',
		(row) => {
			if (part !== 'day' && seatGone(slotKeyFor(part as SeatPart, a.job), row as never))
				return notFound(SERVICE_GONE_WORDS);
			const has = Object.fromEntries(
				[...SERVICE_SLOT_KEYS, ...Object.keys(row).filter(isExtraSlot)].map((k) => [
					k,
					row[colOf(k)]
				])
			);
			// Photo and Video's first seat lives with the Creative rota, so only extras are made here.
			if (part === 'day') for (const k of ['photo', 'video']) has[k] = '';
			const slot = freeSeat(has, part, a.job);
			return slot ? { [colOf(slot)]: '' } : invalid('That is as many as one job can have.');
		},
		sundayWrite(c, a.id)
	);
}

async function setAwayHub(c: Ctx, a: Extract<Action, { action: 'setAway' }>) {
	const person = String(a.person ?? '').trim();
	if (!person || !(await personRow(c, person)))
		return notFound('That person is not on the Roster.');
	return retryRow(
		() => sundayRow(c, a.id),
		'That Sunday is not on the rota.',
		(row) => {
			const names = new Set(awayList(row.away));
			if (a.away) names.add(person);
			else names.delete(person);
			return { away: awayText([...names]) };
		},
		sundayWrite(c, a.id)
	);
}

/**
 * "I can't make it": clears the person's AV jobs on that row and adds them to Away, in one
 * guarded write. `expected` lists the jobs they hold (the Sheet's shape; Photo and Video are
 * freed by creative-rota.ts and ignored here). No email and no Swap Log row: the hub's own
 * decline (requests.ts) is the record.
 */
async function cantMakeItHub(c: Ctx, a: Extract<Action, { action: 'cantMakeIt' }>) {
	const jobs = (a.expected ?? '')
		.split(',')
		.map((s) => s.trim())
		.filter(isAvSlot)
		.sort(bySlot);
	return retryRow(
		() => sundayRow(c, a.id),
		'That Sunday is not on the rota.',
		(row) => {
			const holds = [...SERVICE_SLOT_KEYS, ...(Object.keys(row).filter(isExtraSlot) as SlotKey[])]
				.sort(bySlot)
				// A team added in the hub has its own "I can't make it" (team-part.ts).
				.filter((k) => !isTeamSeat(k) && !seatGone(k, row as never) && row[colOf(k)] === a.by);
			const asked = jobs.filter((k) => !seatGone(k, row as never));
			if (a.expected !== undefined && holds.join(',') !== asked.join(','))
				return stale(holds.join(','));
			const out: Row = { away: awayText([...awayList(row.away), a.by]) };
			for (const k of holds) out[colOf(k)] = '';
			return out;
		},
		sundayWrite(c, a.id)
	);
}

async function setMyWishesHub(c: Ctx, a: Extract<Action, { action: 'setMyWishes' }>) {
	const rota = (a.person ?? a.by).trim();
	const wish: Row = {};
	if (a.services !== undefined) wish.services = String(a.services).trim();
	if (a.maxPerMonth !== undefined) wish.max_per_month = String(a.maxPerMonth).trim();
	if (a.best !== undefined) wish.best = String(a.best).trim();
	for (const [key, col] of PREF_COLUMNS)
		if (a.prefs?.[key] !== undefined) wish[col] = String(a.prefs[key]).trim();
	if (Object.values(wish).some((v) => v.length > 300)) return invalid('That answer is too long.');
	if (wish.max_per_month && !/^[1-5]$/.test(wish.max_per_month))
		return invalid('Most a month is 1 to 5, or blank.');
	return retryRow(
		() => personRow(c, rota),
		'That person is not on the Roster.',
		() => wish,
		(row, v, ch) => guardedUpdate(c, 'people', { rota }, v, row, ch)
	);
}

const TRAINING_VALUES = ['Trained', 'Training', NO_MARK] as const;

async function setTrainingHub(c: Ctx, a: Extract<Action, { action: 'setTraining' }>) {
	const value = TRAINING_VALUES.find(
		(v) =>
			v.toLowerCase() ===
			String(a.value ?? '')
				.trim()
				.toLowerCase()
	);
	if (!value) return invalid('a mark is Trained, Training or Not trained');
	if (!isAvJob(a.job)) return setJobMark(c, a, value);
	const job = a.job;
	const marked = () =>
		readOne(
			c,
			`SELECT * FROM av_training WHERE name = ? AND job = ? AND archived_at IS NULL`,
			a.name,
			job
		);
	// Somebody added without going on the schedule has no marks yet: their list starts with this one.
	if (!(await marked()) && (await livePeople(c)).some((p) => p.full.trim() === a.name.trim()))
		await addTrainingRow(c, a.name);
	return retryRow(
		marked,
		'That person has no training row.',
		(row) => {
			const current = row.value || NO_MARK;
			if (a.expected !== undefined && (a.expected.trim() || NO_MARK) !== current)
				return stale(current);
			return { value };
		},
		(row, v, ch) => guardedUpdate(c, 'training', { name: a.name, job }, v, row, ch)
	);
}

/** A mark for a job added in the hub (`job_marks`): the row is made the first time it is set. */
async function setJobMark(
	c: Ctx,
	a: Extract<Action, { action: 'setTraining' }>,
	value: string
): Promise<ActionResult> {
	const known = await c.db
		.prepare(`SELECT 1 FROM jobs WHERE key = ? AND team != 'worship'`)
		.bind(a.job)
		.first();
	if (!known) return invalid('That job is not on the list.');
	const full = a.name.trim();
	if (!(await livePeople(c)).some((p) => p.full.trim() === full))
		return notFound('That person is not on the Roster.');
	const was = (await marksFor(c.db, a.job)).get(full) || NO_MARK;
	if (a.expected !== undefined && (a.expected.trim() || NO_MARK) !== was) return stale(was);
	if (was === value) return ok();
	await c.db.batch([
		c.db
			.prepare(
				`INSERT INTO job_marks (job, name, value, changed_at, changed_by)
				 VALUES (?1, ?2, ?3, ?4, ?5)
				 ON CONFLICT (job, name) DO UPDATE SET value = excluded.value,
				   version = version + 1, changed_at = excluded.changed_at, changed_by = excluded.changed_by`
			)
			.bind(a.job, full, value, c.at, c.by),
		historyRow(c, 'training', `${full}|${a.job}`, 'value', was, value)
	]);
	return ok();
}

/** Every job Not trained for a full name with no Training row (moving On rota, a new person). */
async function addTrainingRow(c: Ctx, full: string) {
	const name = full.trim();
	if (!name) return;
	for (const job of AV_JOBS)
		await insertRow(c, 'training', { name, job, value: NO_MARK }, ['name', 'job']);
}

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
export const emailsOf = (v: string) =>
	v
		.split(/[,;\s]+/)
		.map((e) => e.trim().toLowerCase())
		.filter(Boolean);

async function emailTaken(c: Ctx, email: string, except: string): Promise<boolean> {
	const wanted = new Set(emailsOf(email));
	return (await livePeople(c)).some(
		(p) => p.rota !== except && emailsOf(p.email).some((e) => wanted.has(e))
	);
}

const ROSTER_COLUMN = {
	status: 'status',
	until: 'until',
	email: 'email',
	services: 'services',
	maxPerMonth: 'max_per_month',
	guardian: 'guardian',
	getsRota: 'gets_rota'
} as const;

async function setRosterFieldHub(c: Ctx, a: Extract<Action, { action: 'setRosterField' }>) {
	const col = ROSTER_COLUMN[a.field as keyof typeof ROSTER_COLUMN];
	if (!col) return invalid('That Roster field is not changed from the hub.');
	const value = String(a.value ?? '').trim();
	if (col === 'status' && value !== ON_ROTA && value !== 'Not on rota')
		return invalid('Status is On rota or Not on rota.');
	if (col === 'until' && value && !/^\d{4}-\d{2}-\d{2}$/.test(value))
		return invalid('The last Sunday is a date (yyyy-MM-dd) or blank.');
	if (col === 'max_per_month' && value && !/^[1-5]$/.test(value))
		return invalid('Most a month is 1 to 5, or blank.');
	if (col === 'email' && value) {
		if (!emailsOf(value).every((e) => EMAIL.test(e)))
			return invalid('That is not an email address.');
		if (await emailTaken(c, value, a.name)) return invalid('Someone else already has that email.');
	}
	if (col === 'gets_rota' && value !== 'Yes' && value !== 'No' && value !== '')
		return invalid('Gets the rota email is Yes or No.');
	if (col === 'guardian' && value.length > 254) return invalid('That guardian is too long.');
	if (col === 'services' && value.length > 60) return invalid('That is not a services value.');
	let full = '';
	const res = await retryRow(
		() => personRow(c, a.name),
		'That person is not on the Roster.',
		(row) => {
			full = row.full;
			if (a.expected !== undefined && a.expected.trim() !== row[col]) return stale(row[col]);
			return { [col]: value };
		},
		(row, v, ch) => guardedUpdate(c, 'people', { rota: a.name }, v, row, ch)
	);
	if (res.ok && col === 'status' && value === ON_ROTA) await addTrainingRow(c, full);
	return res;
}

async function addRosterPersonHub(c: Ctx, a: Extract<Action, { action: 'addRosterPerson' }>) {
	const full = String(a.name ?? '')
		.trim()
		.replace(/\s+/g, ' ');
	if (!full || full.length > 80) return invalid('Type their first and last name.');
	const email = (a.email ?? '').trim();
	const guardian = (a.guardian ?? '').trim();
	if (!email && !guardian) return invalid('An email, or a guardian, is needed.');
	if (email && !emailsOf(email).every((e) => EMAIL.test(e)))
		return invalid('That is not an email address.', 'email');
	const status = a.status ?? 'Not on rota';
	const people = await livePeople(c);
	const lower = (s: string) => s.trim().toLowerCase();
	if (people.some((p) => lower(p.full) === lower(full)))
		return invalid('That full name is already on the Roster.');
	if (email && (await emailTaken(c, email, '')))
		return invalid('Someone else already has that email.', 'email');
	const taken = new Set(people.map((p) => lower(p.rota)));
	const wanted = (a.rota ?? '').trim();
	if (wanted && taken.has(lower(wanted)))
		return invalid('That rota name is already on the Roster.');
	const rota = wanted || scheduleName(full, taken);
	if (!rota) return invalid('Somebody already has that name. Add a last name, or a middle one.');
	const row: Row = {
		rota,
		full,
		status,
		email,
		services: (a.services ?? 'Both').trim(),
		guardian
	};
	if (!(await insertRow(c, 'people', row, ['rota'])))
		return invalid('That rota name is already on the Roster.');
	if (status === ON_ROTA) await addTrainingRow(c, full);
	return ok({ rota });
}

export const TIME = /^\d{1,2}(:\d{2})?\s*(am|pm)?$/i;
const setupRow = (c: Ctx, key: string) =>
	readOne(c, `SELECT * FROM av_setup WHERE key = ? AND archived_at IS NULL`, key);

async function setSetupValueHub(c: Ctx, a: Extract<Action, { action: 'setSetupValue' }>) {
	const value = String(a.value ?? '').trim();
	const m = /^service([12])(Before|After)$/.exec(a.key);
	if (a.key === 'swapDate') {
		if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return invalid('The swap date is a date.');
	} else if (!m) return invalid('That Setup value is not changed from the hub.');
	else if (!TIME.test(value)) return invalid('A time reads like 9:30 or 11:00 am.');
	return retryRow(
		() => setupRow(c, a.key),
		'That Setup value is not in the hub.',
		(row) =>
			a.expected !== undefined && a.expected.trim() !== row.value ? stale(row.value) : { value },
		(row, v, ch) => guardedUpdate(c, 'setup', { key: a.key }, v, row, ch)
	);
}

/** A new Schedule row. `note` makes it a special service; the seats in `open` (from the service
 *  types' jobs, `openSlots`) are blank, the other old jobs not needed. */
function newSunday(
	id: string,
	date: string,
	note: string,
	open: ReadonlySet<SlotKey>,
	place: { id: string; other: string } = { id: '', other: '' }
): Row {
	return {
		service_id: id,
		date,
		special: note ? '1' : '0',
		note,
		...Object.fromEntries(
			SERVICE_SLOT_KEYS.map((k) => [SLOT_COLUMNS[k], open.has(k) ? '' : NOT_NEEDED])
		),
		...Object.fromEntries(
			[...open]
				.filter(isExtraSlot)
				.sort(bySlot)
				.map((k) => [k, ''])
		),
		standby: '',
		learning: '',
		away: '',
		place_id: place.id,
		place_other: place.other
	};
}

/** What a special service opens: the borrowed service's jobs, or with none named the first two's
 *  (a service added in the hub is its own, and weekly). */
function borrowedSeats(list: Parameters<typeof openSeats>[0], type?: ServiceKey) {
	return openSeats(
		list.filter((x) => (type ? x.type === type : x.type === 'trad' || x.type === 'cont'))
	);
}

/** A special's own numbers laid over the type it starts from; a string says what is wrong. */
export async function specialList(
	db: D1Database,
	type: 'trad' | 'cont',
	counts: Record<string, number>,
	date: string
): Promise<TypeJob[] | string> {
	const cat = await readCatalog(db);
	const list = typeJobsOn(cat, cat.typeJobs, date).filter(
		(x) => x.type === type && !Object.hasOwn(counts, x.job)
	);
	for (const [key, need] of Object.entries(counts)) {
		const job = cat.jobs.find((j) => j.key === key);
		if (!job || job.retired || job.dayWide || !isLeaderTeam(job.team))
			return 'That job is not in the list.';
		if (!Number.isInteger(need) || need < 0 || need > TYPE_JOB_MAX)
			return `${job.name} needs 0 to ${TYPE_JOB_MAX} people.`;
		if (need) list.push({ type, job: key, need });
	}
	return openSeats(list, type).size ? list : 'Give it at least one job.';
}

async function specialSeats(
	db: D1Database,
	type: 'trad' | 'cont',
	counts: Record<string, number>,
	date: string
): Promise<Set<SlotKey> | string> {
	const list = await specialList(db, type, counts, date);
	return typeof list === 'string' ? list : openSeats(list, type);
}

/** A special's own place: a saved one, or words typed once; a string says what is wrong. */
export async function specialPlace(
	db: D1Database,
	a: { place?: string; placeOther?: string }
): Promise<{ id: string; other: string } | string> {
	const place = { id: (a.place ?? '').trim(), other: (a.placeOther ?? '').trim() };
	if (place.other.length > CATALOG_LIMITS.place) return 'Use a shorter place name.';
	if (place.id) {
		const saved = await db
			.prepare(`SELECT id FROM places WHERE id = ? AND retired_at IS NULL`)
			.bind(place.id)
			.first();
		if (!saved) return 'Pick a place from the list.';
		place.other = '';
	}
	return place;
}

export const timesOf = (times: string | undefined) =>
	(times ?? '')
		.split(',')
		.map((t) => t.trim())
		.filter(Boolean);

/**
 * A special service: one new Schedule row per time, its own numbers open (or, with none, the jobs
 * of the service type it borrows; absent = the first two's) and the rest marked not needed. The same date, name and time again adds
 * nothing. Ids follow the Sheet's: the date, then date#2, date#3.
 */
async function addSpecialServiceHub(c: Ctx, a: Extract<Action, { action: 'addSpecialService' }>) {
	const name = String(a.name ?? '').trim();
	if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date) || a.date < c.today)
		return invalid('A special service needs a date that is not past.');
	if (!name || name.length > 60 || name.includes(','))
		return invalid('A name with no comma, please.');
	const times = timesOf(a.times);
	if (times.some((t) => !TIME.test(t))) return invalid('A time reads like 7 pm or 8:30 pm.');
	if (new Date(`${a.date}T12:00:00Z`).getUTCDay() === 0 && !times.length)
		return invalid('A Sunday special needs a time.');
	if (a.type !== undefined && a.type !== 'trad' && a.type !== 'cont')
		return invalid('Pick a service type from the list.');
	const place = await specialPlace(c.db, a);
	if (typeof place === 'string') return invalid(place);
	const { results } = await c.db
		.prepare(`SELECT service_id, note FROM av_sundays WHERE date = ?`)
		.bind(a.date)
		.all<{ service_id: string; note: string }>();
	const ids = new Set(results.map((r) => r.service_id));
	const notes = new Set(results.map((r) => r.note));
	const open = a.counts
		? await specialSeats(c.db, a.type ?? 'trad', a.counts, a.date)
		: borrowedSeats(typeJobsOn(await readCatalog(c.db), await readTypeJobs(c.db), a.date), a.type);
	if (typeof open === 'string') return invalid(open);
	for (const time of times.length ? times : ['']) {
		const note = time ? `${name}, ${time}` : name;
		if (notes.has(note)) continue;
		let n = 1;
		let id = a.date;
		while (ids.has(id)) id = `${a.date}#${++n}`;
		const row = newSunday(id, a.date, note, open, place);
		if (!(await insertRow(c, 'sundays', row, ['service_id']))) return busy();
		ids.add(id);
		notes.add(note);
	}
	return ok();
}

/** How many dates and times one "Add a service" may make. */
const DATES_MAX = 30;

/**
 * One special service on several dates, written together or not at all: a row for each date and
 * time with its places open and nobody on them. A date that already has the same name and time is
 * left alone. Answers with the rows it made, in date order.
 */
async function addServiceDatesHub(c: Ctx, a: Extract<Action, { action: 'addServiceDates' }>) {
	const name = String(a.name ?? '').trim();
	if (!name || name.length > 40 || name.includes(','))
		return invalid('A name with no comma, please.');
	if (a.type !== 'trad' && a.type !== 'cont') return invalid('Pick a service type from the list.');
	const dates = [...new Set(a.dates ?? [])].sort();
	if (!dates.length) return invalid('Pick at least one date.');
	if (dates.length > DATES_MAX) return invalid(`Pick ${DATES_MAX} dates or fewer at a time.`);
	if (dates.some((d) => !isDay(d) || d < c.today)) return invalid('Pick dates that are not past.');
	if (dates.at(-1)! > endOfNextYear(c.today))
		return invalid('Pick dates no later than the end of next year.');
	const times = [...new Set(timesOf(a.times))];
	if (times.length > 4 || times.some((t) => !TIME.test(t)))
		return invalid('A time reads like 7 pm or 8:30 pm.');
	if (!times.length && dates.some((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === 0))
		return invalid('A Sunday special needs a time.');
	const place = await specialPlace(c.db, a);
	if (typeof place === 'string') return invalid(place);
	const list = await specialList(c.db, a.type, a.counts ?? {}, dates[0]);
	if (typeof list === 'string') return invalid(list);
	const open = openSeats(list, a.type);
	const { results } = await c.db
		.prepare(
			`SELECT service_id, date, note, archived_at FROM av_sundays
			 WHERE date IN (SELECT value FROM json_each(?1))`
		)
		.bind(JSON.stringify(dates))
		.all<{ service_id: string; date: string; note: string; archived_at: string | null }>();
	const ids = new Set(results.map((r) => r.service_id));
	// One taken off earlier does not stand in the way of adding it again.
	const there = new Set(
		results.filter((r) => !r.archived_at).map((r) => `${r.date}|${r.note.toLowerCase()}`)
	);
	const made: string[] = [];
	const statements: D1PreparedStatement[] = [];
	const inserts: number[] = [];
	for (const date of dates)
		for (const note of repeatNotes(name, times.join(', '))) {
			if (there.has(`${date}|${note.toLowerCase()}`)) continue;
			let n = 1;
			let id = date;
			while (ids.has(id)) id = `${date}#${++n}`;
			ids.add(id);
			made.push(id);
			inserts.push(statements.length);
			statements.push(
				...rowStatements(c, 'sundays', newSunday(id, date, note, open, place), ['service_id']),
				historyRow(c, 'sundays', id, 'added', null, 'yes')
			);
		}
	if (!made.length) return invalid('Those dates already have this service.');
	const done = await c.db.batch(statements);
	// Someone else took one of the ids a moment before.
	if (inserts.some((i) => !done[i].meta.changes)) return busy();
	return ok({ ids: made });
}

/** How many repeating specials may run at once. */
const REPEATS_MAX = 40;

/**
 * Put a repeat's dates on the Schedule in one transaction: each row with its places open, its
 * history row, and the note that this date is made (so taken off, it is never made again).
 * `before` runs in the same transaction.
 */
async function writeRepeatDates(
	c: Ctx,
	repeat: Pick<RepeatRow, 'id' | 'type' | 'counts' | 'placeId' | 'placeOther'>,
	dates: { date: string; note: string }[],
	before: D1PreparedStatement[] = []
): Promise<number> {
	const { results } = await c.db
		.prepare(`SELECT service_id FROM av_sundays WHERE date IN (SELECT value FROM json_each(?1))`)
		.bind(JSON.stringify(dates.map((d) => d.date)))
		.all<{ service_id: string }>();
	const ids = new Set(results.map((r) => r.service_id));
	const open = openSeats(
		Object.entries(repeat.counts).map(([job, need]) => ({ type: repeat.type, job, need })),
		repeat.type
	);
	const statements = [...before];
	for (const { date, note } of dates) {
		let n = 1;
		let id = date;
		while (ids.has(id)) id = `${date}#${++n}`;
		ids.add(id);
		const row = newSunday(id, date, note, open, {
			id: repeat.placeId,
			other: repeat.placeOther
		});
		statements.push(
			...rowStatements(c, 'sundays', row, ['service_id']),
			historyRow(c, 'sundays', id, 'added', null, 'yes'),
			c.db
				.prepare(`INSERT INTO repeat_dates (repeat_id, on_date, service_id) VALUES (?1, ?2, ?3)`)
				.bind(repeat.id, date, id)
		);
	}
	if (statements.length) await c.db.batch(statements);
	return dates.length;
}

async function addRepeatHub(c: Ctx, a: Extract<Action, { action: 'addRepeat' }>) {
	const name = String(a.name ?? '').trim();
	if (!name || name.length > 40 || name.includes(','))
		return invalid('A name with no comma, please.');
	if (a.type !== 'trad' && a.type !== 'cont') return invalid('Pick a service type from the list.');
	if (!isRule(a.rule)) return invalid('Pick how often it is.');
	if (!isDay(a.from) || a.from < c.today) return invalid('Start it on a date that is not past.');
	if (a.rule.startsWith('yearly:') && namedDay(a.from) !== a.rule.slice(7))
		return invalid(`${a.from} is not ${a.rule.slice(7)}.`);
	const until = a.until ?? '';
	if (until && (!isDay(until) || until < a.from))
		return invalid('The last date comes after the first.');
	const times = timesOf(a.times);
	if (times.length > 4 || times.some((t) => !TIME.test(t)))
		return invalid('A time reads like 7 pm or 8:30 pm.');
	const end = endOfNextYear(c.today);
	const sunday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay() === 0;
	if (!times.length && ruleDates(a.rule, a.from, a.from, end, until).some(sunday))
		return invalid('A Sunday special needs a time.');
	const place = await specialPlace(c.db, a);
	if (typeof place === 'string') return invalid(place);
	const list = await specialList(c.db, a.type, a.counts ?? {}, a.from);
	if (typeof list === 'string') return invalid(list);
	const running = await readRepeats(c.db);
	if (running.length >= REPEATS_MAX) return invalid('That is a lot of repeating services.');
	if (running.some((r) => r.name.toLowerCase() === name.toLowerCase() && r.rule === a.rule))
		return invalid('That one already repeats like this.');
	const repeat = {
		id: `rep${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`,
		name,
		type: a.type,
		times: times.join(', '),
		placeId: place.id,
		placeOther: place.other,
		counts: Object.fromEntries(list.map((x) => [x.job, x.need])),
		rule: a.rule,
		start: a.from,
		until,
		made: []
	};
	const taken = await takenNotes(c.db, a.from);
	await writeRepeatDates(c, repeat, planRepeat(repeat, taken, c.today, end), [
		c.db
			.prepare(
				`INSERT INTO repeats (id, name, type, times, place_id, place_other, counts, rule,
				   starts_on, until_on, changed_at, changed_by)
				 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`
			)
			.bind(
				repeat.id,
				repeat.name,
				repeat.type,
				repeat.times,
				repeat.placeId,
				repeat.placeOther,
				JSON.stringify(repeat.counts),
				repeat.rule,
				repeat.start,
				repeat.until,
				c.at,
				c.by
			)
	]);
	return ok();
}

/** `date|note` of every row from a day on, taken-off ones included. */
async function takenNotes(db: D1Database, from: string): Promise<Set<string>> {
	const { results } = await db
		.prepare(`SELECT date, note FROM av_sundays WHERE date >= ?1`)
		.bind(from)
		.all<{ date: string; note: string }>();
	return new Set(results.map((r) => `${r.date}|${r.note.toLowerCase()}`));
}

/** Take rows off the Schedule, each with a history row; the caller has checked nobody is on them. */
function takeOff(c: Ctx, ids: string[]): D1PreparedStatement[] {
	if (!ids.length) return [];
	return [
		c.db
			.prepare(
				`UPDATE av_sundays SET archived_at = ?2, version = version + 1, changed_at = ?2,
				   changed_by = ?3
				 WHERE archived_at IS NULL AND service_id IN (SELECT value FROM json_each(?1))`
			)
			.bind(JSON.stringify(ids), c.at, c.by),
		...ids.map((id) => historyRow(c, 'sundays', id, 'archived', null, 'yes'))
	];
}

/** Which of these rows someone is on. */
async function heldRows(db: D1Database, ids: string[]): Promise<Set<string>> {
	const { results } = await db
		.prepare(HELD_SQL)
		.bind(JSON.stringify(ids))
		.all<{ service_id: string }>();
	return new Set(results.map((r) => r.service_id));
}

/** No more dates: later ones with nobody on them come off, the rest stay. */
async function stopRepeatHub(c: Ctx, a: Extract<Action, { action: 'stopRepeat' }>) {
	const got = await c.db
		.prepare(`SELECT version, stopped_at FROM repeats WHERE id = ?1`)
		.bind(a.id)
		.first<{ version: number; stopped_at: string | null }>();
	if (!got) return notFound('That repeat is not in the hub.');
	if (got.stopped_at) return ok();
	if (got.version !== a.version) return stale(a.id);
	const { results } = await c.db
		.prepare(
			`SELECT d.service_id FROM repeat_dates r JOIN av_sundays d ON d.service_id = r.service_id
			 WHERE r.repeat_id = ?1 AND d.date >= ?2 AND d.archived_at IS NULL`
		)
		.bind(a.id, c.today)
		.all<{ service_id: string }>();
	const ids = results.map((r) => r.service_id);
	const held = await heldRows(c.db, ids);
	await c.db.batch([
		c.db
			.prepare(
				`UPDATE repeats SET stopped_at = ?2, version = version + 1, changed_at = ?2,
				   changed_by = ?3 WHERE id = ?1`
			)
			.bind(a.id, c.at, c.by),
		...takeOff(
			c,
			ids.filter((id) => !held.has(id))
		)
	]);
	return ok();
}

/** Skip one special date (refused while anyone is on it), or bring it back. */
async function setSpecialOffHub(c: Ctx, a: Extract<Action, { action: 'setSpecialOff' }>) {
	const row = await c.db
		.prepare(`SELECT date, special, archived_at FROM av_sundays WHERE service_id = ?1`)
		.bind(a.id)
		.first<{ date: string; special: string | number; archived_at: string | null }>();
	if (!row) return notFound('That date is not on the Schedule.');
	if (String(row.special) !== '1' || row.date < c.today)
		return invalid('Only a special service still to come can be taken off.');
	if ((row.archived_at != null) === a.off) return ok();
	if (!a.off) {
		await c.db.batch([
			c.db
				.prepare(
					`UPDATE av_sundays SET archived_at = NULL, version = version + 1, changed_at = ?2,
					   changed_by = ?3 WHERE service_id = ?1`
				)
				.bind(a.id, c.at, c.by),
			historyRow(c, 'sundays', a.id, 'archived', 'yes', 'no')
		]);
		return ok();
	}
	if ((await heldRows(c.db, [a.id])).size) return invalid('Someone is on it. Take them off first.');
	await c.db.batch(takeOff(c, [a.id]));
	return ok();
}

const DRAFT_COLS = [...SERVICE_SLOT_KEYS.map((k) => SLOT_COLUMNS[k]), 'standby', 'learning'];

/**
 * The draft into BLANK Schedule cells only, up to `until` (or the draft's "Apply until"), rows
 * matched by date and note, re-checking Away, the Roster and the same row, as the Sheet's run
 * does. The draft is the hub's own (`av_draft`, migration 0197), never the Sheet's tab.
 */
async function applyDraftHub(c: Ctx, a: Extract<Action, { action: 'applyDraft' }>) {
	const meta = await c.db
		.prepare(`SELECT until FROM av_draft_meta WHERE id = 1`)
		.first<{ until: string | null }>();
	if (!meta) return notFound('There is no Draft Rota.');
	const until = (a.until ?? meta.until ?? '').trim();
	if (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) return invalid('Apply until is a date.');
	const { results } = await c.db
		.prepare(`SELECT * FROM av_draft WHERE archived_at IS NULL ORDER BY sort, row_id`)
		.all<Record<string, unknown>>();
	if (!results.length) return notFound('There is no Draft Rota.');
	const onRota = new Set((await livePeople(c)).filter((p) => serving(c, p)).map((p) => p.rota));
	for (const d of results.map(strings)) {
		if (d.date < c.today || (until && d.date > until)) continue;
		const target = await c.db
			.prepare(
				`SELECT service_id FROM av_sundays WHERE date = ? AND note = ? AND archived_at IS NULL`
			)
			.bind(d.date, d.note)
			.first<{ service_id: string }>();
		if (!target) continue;
		const res = await retryRow(
			() => sundayRow(c, target.service_id),
			'That Sunday is not on the rota.',
			(row) => {
				const away = new Set(awayList(row.away));
				const on = new Set(
					[...DRAFT_COLS, ...Object.keys(row).filter(isExtraSlot)]
						.map((col) => row[col])
						.filter(Boolean)
				);
				const out: Row = {};
				for (const col of DRAFT_COLS) {
					const v = d[col] ?? '';
					if (row[col] || !v || seatGone(col, row as never)) continue;
					if (v !== NOT_NEEDED && (away.has(v) || !onRota.has(v) || on.has(v))) continue;
					out[col] = v;
					if (v !== NOT_NEEDED) on.add(v);
				}
				return out;
			},
			sundayWrite(c, target.service_id)
		);
		if (!res.ok) return res;
	}
	return ok();
}

// ---------- the Draft Rota in the hub (2026-12-09, migration 0197) ----------

/** The draft's columns as stored: the six AV jobs, then Photo and Video (copied, never edited). */
const DRAFT_SLOT_COLS = SERVICE_SLOT_KEYS.map((k) => SLOT_COLUMNS[k]);

export interface AvDraft {
	rows: Service[];
	meta: DraftMeta;
}

const jsonList = <T>(v: unknown): T[] => {
	try {
		const out = JSON.parse(text(v) || '[]');
		return Array.isArray(out) ? (out as T[]) : [];
	} catch {
		return [];
	}
};

function draftService(r: Record<string, unknown>): Service {
	const slots = Object.fromEntries(
		SERVICE_SLOT_KEYS.map((k) => [k, text(r[SLOT_COLUMNS[k]])])
	) as Service['slots'];
	if (r.photo !== null && r.photo !== undefined) slots.photo = text(r.photo);
	if (r.video !== null && r.video !== undefined) slots.video = text(r.video);
	return {
		id: text(r.row_id),
		date: text(r.date),
		special: Number(r.special) === 1,
		note: text(r.note),
		slots,
		away: jsonList<string>(r.away).map(String),
		standby: text(r.standby),
		learning: text(r.learning)
	};
}

/** The hub's draft, or null before the one-time import. Archived rows are left out. */
export async function readAvDraft(db: D1Database): Promise<AvDraft | null> {
	const [meta, rows] = await db.batch([
		db.prepare(`SELECT * FROM av_draft_meta WHERE id = 1`),
		db.prepare(`SELECT * FROM av_draft WHERE archived_at IS NULL ORDER BY sort, row_id`)
	]);
	const m = (meta.results as Record<string, unknown>[])[0];
	if (!m) return null;
	return {
		rows: (rows.results as Record<string, unknown>[]).map(draftService),
		meta: {
			filledAt: (m.filled_at as string | null) ?? null,
			until: (m.until as string | null) || null,
			open: jsonList<DraftMeta['open'][number]>(m.open)
		}
	};
}

/**
 * Copy the Sheet's Draft Rota (the snapshot's `draft` and `draftMeta`) into the hub, once: the
 * rows and the meta row go in one batch, and once `av_draft_meta` exists this never runs again,
 * whatever the Sheet sends later. Returns the rows copied, or null when it had already run.
 */
export async function seedAvDraft(
	db: D1Database,
	snap: Snapshot,
	now = new Date()
): Promise<number | null> {
	if (await db.prepare(`SELECT 1 FROM av_draft_meta WHERE id = 1`).first()) return null;
	const at = now.toISOString();
	const rows = snap.draft ?? [];
	const cols = [
		'row_id',
		'sort',
		'date',
		'special',
		'note',
		...DRAFT_SLOT_COLS,
		'photo',
		'video',
		'standby',
		'learning',
		'away',
		'changed_at',
		'changed_by'
	];
	const insert = `INSERT INTO av_draft (${cols.join(', ')})
		VALUES (${cols.map((_, i) => `?${i + 1}`).join(', ')}) ON CONFLICT DO NOTHING`;
	const st = rows.map((s, i) =>
		db
			.prepare(insert)
			.bind(
				s.id,
				i,
				s.date,
				s.special ? 1 : 0,
				text(s.note),
				...SERVICE_SLOT_KEYS.map((k) => text(s.slots?.[k])),
				s.slots?.photo ?? null,
				s.slots?.video ?? null,
				text(s.standby),
				text(s.learning),
				JSON.stringify(s.away ?? []),
				at,
				'import'
			)
	);
	const m = snap.draftMeta;
	st.push(
		db
			.prepare(
				`INSERT INTO av_draft_meta (id, filled_at, until, open, imported_at)
				 VALUES (1, ?1, ?2, ?3, ?4) ON CONFLICT (id) DO NOTHING`
			)
			.bind(m?.filledAt ?? null, m?.until ?? null, JSON.stringify(m?.open ?? []), at)
	);
	await db.batch(st);
	return rows.length;
}

/** A stamp of the draft, so the pull rewrites the mirror when a draft cell moves. */
export async function avDraftStamp(db: D1Database): Promise<string> {
	const r = await db
		.prepare(
			`SELECT count(*) || ':' || ifnull(max(changed_at), '') || ':' ||
			   ifnull((SELECT imported_at FROM av_draft_meta WHERE id = 1), '') AS stamp
			 FROM av_draft`
		)
		.first<{ stamp: string }>();
	return `draft:${r?.stamp ?? ''}`;
}

/** Lay the hub's draft over a snapshot (in place) before the mirror is written. */
export function overlayAvDraft(snap: Snapshot, draft: AvDraft): Snapshot {
	snap.draft = draft.rows;
	snap.draftMeta = draft.meta;
	return snap;
}

const draftRow = (c: Ctx, id: string) =>
	readOne(c, `SELECT * FROM av_draft WHERE row_id = ? AND archived_at IS NULL`, id);

/** One guarded write of one draft row, with a history row per changed field. */
async function draftWrite(c: Ctx, id: string, version: number, was: Row, changes: Row) {
	const fields = Object.keys(changes).filter((f) => text(was[f]) !== changes[f]);
	if (!fields.length) return true;
	const res = await c.db
		.prepare(
			`UPDATE av_draft SET ${fields.map((f, i) => `${f} = ?${5 + i}`).join(', ')},
			   version = version + 1, changed_at = ?3, changed_by = ?4
			 WHERE row_id = ?1 AND version = ?2 AND archived_at IS NULL`
		)
		.bind(id, version, c.at, c.by, ...fields.map((f) => changes[f]))
		.run();
	if (!res.meta.changes) return false;
	await c.db.batch(
		fields.map((f) =>
			c.db
				.prepare(
					`INSERT INTO av_draft_history (at, who, row_id, field, old_value, new_value)
					 VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
				)
				.bind(c.at, c.by, id, f, text(was[f]), changes[f])
		)
	);
	return true;
}

/**
 * One Draft Rota cell (an AV job, Standby or Learning), as the Sheet's setDraftCell did: the
 * same pick lists as the Schedule, `stale` with what the draft holds now, one guarded write.
 * Never the date, the note, Away, Photo or Video.
 */
async function setDraftCellHub(c: Ctx, a: Extract<Action, { action: 'setDraftCell' }>) {
	const cell = a.slot as string;
	// The draft holds the six columns only, never an extra seat.
	const job = (SERVICE_SLOT_KEYS as readonly string[]).includes(cell);
	if (!job && cell !== 'standby' && cell !== 'learning')
		return invalid('That is not a cell the Draft Rota has.');
	const col = job ? SLOT_COLUMNS[cell as FixedSlotKey] : cell;
	const id = String(a.id ?? '').trim();
	if (!id) return invalid('id is required');
	const value = String(a.value ?? '').trim();
	if (value && !(await allowedFor(c, cell)).includes(value))
		return invalid(`${value} is not on the list for that job`);
	return retryRow(
		() => draftRow(c, id),
		'That row is not in the Draft Rota.',
		(row) =>
			a.expected !== undefined && a.expected.trim() !== row[col]
				? stale(row[col])
				: { [col]: value },
		(row, v, ch) => draftWrite(c, id, v, row, ch)
	);
}

// ---------- the three forms (step A7), what the script's handlers did to the rota ----------

/** A history row for words someone typed on a form (the Sheet kept them in its logs). */
const formNote = (c: Ctx, area: AvArea, key: string, field: string, words: string) =>
	historyRow(c, area, key, field, null, words).run();

async function onRotaPerson(c: Ctx): Promise<Row | null> {
	const got = await personRow(c, c.by);
	return got && got.row.status === ON_ROTA ? got.row : null;
}

/**
 * The check-in: services, how often and best contact on the person's row, and each away date
 * marked on every row of that day. A phone number is never kept in the hub.
 */
async function checkInHub(c: Ctx, a: Extract<Action, { action: 'checkIn' }>) {
	if (!(await onRotaPerson(c))) return invalid('Only someone on the rota can send a check-in.');
	const wishes = await setMyWishesHub(c, {
		action: 'setMyWishes',
		by: c.by,
		services: a.services,
		maxPerMonth: String(a.often),
		best: a.contact
	});
	if (!wishes.ok) return wishes;
	for (const date of a.away ?? []) {
		const { results } = await c.db
			.prepare(`SELECT service_id FROM av_sundays WHERE date = ? AND archived_at IS NULL`)
			.bind(date)
			.all<{ service_id: string }>();
		for (const { service_id } of results) {
			const res = await setAwayHub(c, {
				action: 'setAway',
				by: c.by,
				id: service_id,
				person: c.by,
				away: true
			});
			if (!res.ok) return res;
		}
	}
	if (a.note) await formNote(c, 'people', c.by, 'check-in note', a.note);
	if (a.later) await formNote(c, 'people', c.by, 'check-in later dates', a.later);
	return ok();
}

/** "What can you do?": the person's own four marks, as they answered (the form may lower one). */
async function trainingUpdateHub(c: Ctx, a: Extract<Action, { action: 'trainingUpdate' }>) {
	const me = await onRotaPerson(c);
	if (!me) return invalid('Only someone on the rota can send this.');
	const full = me.full.trim();
	if (full) {
		await addTrainingRow(c, full);
		for (const job of AV_JOBS) {
			const value = a.jobs[job];
			if (!value) continue;
			const res = await setTrainingHub(c, {
				action: 'setTraining',
				by: c.by,
				name: full,
				job,
				value
			});
			if (!res.ok) return res;
		}
	}
	if (a.note) await formNote(c, 'training', full || c.by, 'training form note', a.note);
	return ok();
}

/** A Sunday problem: kept in the history (the leaders' email is the hub's, forms.ts). */
async function reportProblemHub(c: Ctx, a: Extract<Action, { action: 'reportProblem' }>) {
	await formNote(
		{ ...c, by: a.anonymous ? 'anonymous' : c.by },
		'sundays',
		a.id ?? 'other',
		'problem',
		`${a.service}: ${a.what} (stream: ${a.stream})`
	);
	return ok();
}

/**
 * The hub's answer to an AV write, or null for anything it does not keep
 * (which goes on as before). Same shapes as the Sheet: `{ok:true, version}` (`rota` for
 * addRosterPerson), `stale` with `current`, `invalid`, `not_found`, `locked`. Never throws: a
 * failure is "error". `cantMakeIt` here is the AV part only (`cantMakeItSplit` wraps it).
 */
export async function hubAvAction(
	db: D1Database,
	a: Action,
	now = new Date()
): Promise<ActionResult | null> {
	if (!isAvAction(a)) return null;
	const c: Ctx = { db, at: now.toISOString(), by: a.by, today: todayIso(now) };
	try {
		switch (a.action) {
			case 'setSlot':
				return await setCell(c, a.id, a.slot, a.value, a.expected);
			case 'addSeat':
				return await addSeatHub(c, a);
			case 'setNote':
				return await setCell(c, a.id, 'note', a.value, a.expected);
			case 'setStandby':
				return await setCell(c, a.id, 'standby', a.value, a.expected);
			case 'setLearning':
				return await setCell(c, a.id, 'learning', a.value, a.expected);
			case 'setAway':
				return await setAwayHub(c, a);
			case 'cantMakeIt':
				return await cantMakeItHub(c, a);
			case 'setMyWishes':
				return await setMyWishesHub(c, a);
			case 'setTraining':
				return await setTrainingHub(c, a);
			case 'setRosterField':
				return await setRosterFieldHub(c, a);
			case 'addRosterPerson':
				return await addRosterPersonHub(c, a);
			case 'setSetupValue':
				return await setSetupValueHub(c, a);
			case 'addSpecialService':
				return await addSpecialServiceHub(c, a);
			case 'addServiceDates':
				return await addServiceDatesHub(c, a);
			case 'addRepeat':
				return await addRepeatHub(c, a);
			case 'stopRepeat':
				return await stopRepeatHub(c, a);
			case 'setSpecialOff':
				return await setSpecialOffHub(c, a);
			case 'setDraftCell':
				return await setDraftCellHub(c, a);
			case 'applyDraft':
				return await applyDraftHub(c, a);
			case 'fillDraft':
				// The Sheet's planner would read its frozen Schedule and Roster.
				return invalid('A new Sheet draft is not made any more. Use the suggestions on this page.');
			case 'checkIn':
				return await checkInHub(c, a);
			case 'trainingUpdate':
				return await trainingUpdateHub(c, a);
			case 'reportProblem':
				return await reportProblemHub(c, a);
		}
	} catch (e) {
		console.error('[av] hub write failed', (e as Error).message);
		return { ok: false, reason: 'error', message: 'The hub could not save that.' };
	}
	return null;
}

// ---------- step A6: housekeeping (the Sheet's Monday jobs) ----------

/** The tables as the housekeeping plan reads them, taken-off Sundays included. The Creative rota
 *  flag (who also needs a Training row) is the mirror's. */
export async function readAvHousekeeping(db: D1Database): Promise<HkState> {
	const [state, all, assigned, trained, creative, newMarks] = await Promise.all([
		readAv(db),
		db.prepare(`SELECT * FROM av_sundays ORDER BY date, service_id`).all<Record<string, unknown>>(),
		db
			.prepare(`SELECT service_id, slot, person FROM assignments WHERE ${rotaSeats()}`)
			.all<Record<string, unknown>>(),
		db.prepare(`SELECT DISTINCT name FROM av_training`).all<{ name: string }>(),
		db.prepare(`SELECT rota FROM people WHERE creative_rota = 1`).all<{ rota: string }>(),
		db
			.prepare(`SELECT job, name, value FROM job_marks`)
			.all<{ job: string; name: string; value: string }>()
	]);
	const marks = new Map(state.training);
	for (const m of newMarks.results) marks.set(`${m.name}|${m.job}`, m.value);
	const flagged = new Set(creative.results.map((r) => r.rota));
	return {
		sundays: withSlots(all.results.map(strings), assigned.results.map(strings)).map((r) => ({
			id: r.service_id,
			date: r.date,
			special: r.special === '1',
			note: r.note,
			archived: !!r.archived_at,
			slots: Object.fromEntries([
				...SERVICE_SLOT_KEYS.map((k) => [k, r[SLOT_COLUMNS[k]]]),
				...Object.keys(r)
					.filter(isExtraSlot)
					.map((k) => [k, r[k]])
			]) as HkState['sundays'][number]['slots'],
			away: awayList(r.away)
		})),
		people: [...state.people.values()].map((p) => ({
			rota: p.rota,
			full: p.full,
			status: p.status,
			until: p.until,
			email: p.email,
			services: p.services,
			creative: flagged.has(p.rota)
		})),
		trainingNames: trained.results.map((r) => r.name),
		marks,
		specials: state.specials.map((s) => ({ name: s.service, when: s.when_text, times: s.times })),
		repeats: await readRepeats(db),
		serviceNames: [state.setup.get('service1Name') ?? '', state.setup.get('service2Name') ?? '']
	};
}

export type HkWritten = {
	sundays: number;
	specials: number;
	times: number;
	leavers: number;
	training: number;
};

/**
 * Do the plan's changes: add, fill in and move, never remove. Each is the same guarded write a
 * person's edit makes, re-checked on the row as it is now, with `system` history rows. A write
 * that fails is counted and the rest go on; running it again does only what is left.
 */
export async function applyHousekeeping(
	db: D1Database,
	plan: HkPlan,
	now = new Date()
): Promise<{ written: HkWritten; failed: number }> {
	const c: Ctx = {
		db,
		at: now.toISOString(),
		by: 'housekeeping',
		today: todayIso(now),
		source: 'system'
	};
	const written: HkWritten = { sundays: 0, specials: 0, times: 0, leavers: 0, training: 0 };
	let failed = 0;
	const step = async (key: keyof HkWritten, write: () => Promise<boolean>) => {
		try {
			if (await write()) written[key]++;
		} catch (e) {
			failed++;
			console.error(`[housekeeping] ${key} write failed`, (e as Error).message);
		}
	};

	// Read once, and only when a date is to be made.
	let typeJobs: ReturnType<typeof readTypeJobs> | undefined;
	// An ordinary Sunday opens every service whose repeat rule has it.
	let types: ReturnType<typeof readCatalog> | undefined;
	const open = async (date: string) => {
		const list = await (typeJobs ??= readTypeJobs(db));
		const cat = await (types ??= readCatalog(db));
		const all = cat.types;
		return openSeats(
			// The numbers usual on that date (a change may start later than today).
			typeJobsOn(cat, list, date).filter((x) =>
				runsOn(
					all.find((t) => t.key === x.type),
					date
				)
			)
		);
	};
	const addDate = (row: Row) => insertRow(c, 'sundays', row, ['service_id']);
	for (const date of plan.sundays)
		await step('sundays', async () => {
			return addDate(newSunday(date, date, '', await open(date)));
		});
	// Before any special row is added: the rows to fill are ones that were already there.
	for (const t of plan.times)
		await step('times', async () => {
			const got = await sundayRow(c, t.id);
			if (!got || timeIn(got.row.note)) return false;
			return guardedUpdate(c, 'sundays', { service_id: t.id }, got.version, got.row, {
				note: t.note
			});
		});
	// Repeating specials, a repeat at a time (each its own places and numbers).
	const repeats = plan.specials.some((s) => s.repeat) ? await readRepeats(db) : [];
	for (const repeat of repeats) {
		const dates = plan.specials.filter((s) => s.repeat === repeat.id);
		if (!dates.length) continue;
		try {
			written.specials += await writeRepeatDates(c, repeat, dates);
		} catch (e) {
			failed++;
			console.error('[housekeeping] repeat write failed', (e as Error).message);
		}
	}
	for (const s of plan.specials.filter((x) => !x.repeat))
		await step('specials', async () => {
			const { results } = await db
				.prepare(`SELECT service_id, note FROM av_sundays WHERE date = ?`)
				.bind(s.date)
				.all<{ service_id: string; note: string }>();
			if (results.some((r) => r.note.toLowerCase() === s.note.toLowerCase())) return false;
			const ids = new Set(results.map((r) => r.service_id));
			let n = 1;
			let id = s.date;
			while (ids.has(id)) id = `${s.date}#${++n}`;
			const type = s.service === undefined ? undefined : s.service === 0 ? 'trad' : 'cont';
			const list = await (typeJobs ??= readTypeJobs(db));
			const cat = await (types ??= readCatalog(db));
			const then = typeJobsOn(cat, list, s.date);
			return addDate(newSunday(id, s.date, s.note, borrowedSeats(then, type)));
		});
	for (const rota of plan.leavers)
		await step('leavers', async () => {
			const got = await personRow(c, rota);
			if (!got || got.row.status !== ON_ROTA || !got.row.until || got.row.until >= c.today)
				return false;
			return guardedUpdate(c, 'people', { rota }, got.version, got.row, {
				status: 'Not on rota'
			});
		});
	for (const p of plan.training)
		await step('training', async () => {
			await addTrainingRow(c, p.full);
			return true;
		});
	return { written, failed };
}
