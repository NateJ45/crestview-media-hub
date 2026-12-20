// Places and services in D1 (migration 0219): read them for the current request, and the writes,
// which only `callAction` reaches (sheet.ts). Every changed field gets a `catalogue_history` row;
// nothing is deleted. docs/REFERENCE.md "Places and services".
import {
	ADDED_SERVICE_KEY,
	catalog,
	DEFAULT_CATALOG,
	JOB_ICON_CHOICES,
	jobHues,
	TYPE_JOB_MAX,
	hubTime,
	jobNamed,
	needOf,
	needOn,
	onSundayRota,
	runsOn,
	setCatalog,
	typeJobsOn,
	valueOn,
	type BandJob,
	type Catalog,
	type DateChange,
	type Job,
	type JobHue,
	type JobIconName,
	type Place,
	type ServiceKey,
	type ServiceType,
	type TypeChange,
	type TypeJob
} from '#lib/catalog.js';
import {
	changedJobs,
	openSeatsOf,
	reshape,
	typeOnDate,
	type DatedRow,
	type Reshape
} from '#lib/date-changes.js';
import { isLeaderTeam } from '#lib/capabilities.js';
import { hasJobList } from '#lib/team-reach.js';
import { bandNumbersOf, isPositionKind, usualBandNeed } from '#lib/band.js';
import { isDay, isRule, ruleHas } from '#lib/repeat-rule.js';
import { avSeats, rotaSeats } from './av-seats-sql.js';
import { bandSeatHeld, syncBandSeats } from './band-rota.js';
import { NOT_NEEDED, type Action, type ActionResult, type Setup } from '#lib/rota-types.js';
import type { FirstTimes } from '#lib/service-sort.js';
import { parseSlot, slotKeyFor } from '#lib/slots.js';

export const CATALOG_LIMITS = {
	place: 40,
	places: 40,
	job: 24,
	bandJob: 40,
	jobs: 30,
	arrive: 240,
	services: 6
} as const;

const SERVICE_NAME = /^[\p{L}\d '&.-]{1,30}$/u;

type Row = Record<string, unknown>;
const text = (v: unknown) => (v == null ? '' : String(v));

/** The church day (New York, `YYYY-MM-DD`) of a stored time; '' for none. */
export function churchDay(at: unknown): string {
	const d = new Date(text(at));
	if (!text(at) || Number.isNaN(d.getTime())) return '';
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: 'America/New_York',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(d);
}

export async function readTypeJobs(db: D1Database): Promise<TypeJob[]> {
	const { results } = await db
		// A stopped service opens nothing on a new date; its numbers are kept for "Bring back".
		.prepare(
			`SELECT * FROM type_jobs WHERE type NOT IN
			   (SELECT key FROM service_types WHERE retired_at IS NOT NULL)
			   AND job NOT IN (SELECT key FROM jobs WHERE team = 'worship')
			 ORDER BY type, sort, job`
		)
		.all<Row>();
	return results.map((r): TypeJob => ({
		type: text(r.type) as ServiceKey,
		job: text(r.job),
		need: Number(r.need)
	}));
}

/** The band's numbers on each service type, kept apart from the Sunday rota's. */
async function readBandTypeJobs(db: D1Database) {
	const { results } = await db
		.prepare(
			`SELECT t.* FROM type_jobs t JOIN jobs j ON j.key = t.job AND j.team = 'worship'
			 WHERE t.type NOT IN (SELECT key FROM service_types WHERE retired_at IS NOT NULL)
			 ORDER BY t.type, j.sort`
		)
		.all<Row>();
	return results.map((r) => ({
		type: text(r.type) as ServiceKey,
		job: text(r.job),
		need: Number(r.need),
		optional: Number(r.optional) === 1
	}));
}

/** When the first two services start, from the rota's Setup: the times and nothing else of it. */
function firstTimesOf(setup: string | undefined): FirstTimes | null {
	const s = setup ? (JSON.parse(setup) as Setup) : null;
	return (
		s && {
			swapDate: s.swapDate,
			services: (s.services ?? []).map(({ key, name, before, after }) => ({
				key,
				name,
				before,
				after
			}))
		}
	);
}

export async function readCatalog(db: D1Database): Promise<Catalog> {
	const [places, types, jobs, typeJobs, changes, dated, bandTypeJobs, setup] = await Promise.all([
		db.prepare(`SELECT * FROM places ORDER BY sort, name`).all<Row>(),
		db.prepare(`SELECT * FROM service_types ORDER BY sort, key`).all<Row>(),
		db.prepare(`SELECT * FROM jobs ORDER BY team, sort, name`).all<Row>(),
		readTypeJobs(db),
		db.prepare(`SELECT * FROM service_changes ORDER BY type, field, from_date`).all<Row>(),
		db.prepare(`SELECT * FROM date_changes ORDER BY on_date, type, field`).all<Row>(),
		readBandTypeJobs(db),
		db.prepare(`SELECT value FROM meta WHERE key = 'setup'`).first<{ value: string }>()
	]);
	return {
		firstTimes: firstTimesOf(setup?.value),
		typeJobs,
		changes: changes.results.map((r): TypeChange => ({
			type: text(r.type) as ServiceKey,
			field: text(r.field),
			from: text(r.from_date),
			value: text(r.value)
		})),
		// Only the band writes a date's own job numbers; a date's own seats say it for the rota.
		dated: dated.results
			.filter((r) => !text(r.field).startsWith('job:'))
			.map((r): DateChange => ({
				date: text(r.on_date),
				type: text(r.type) as ServiceKey,
				field: text(r.field) as DateChange['field'],
				value: text(r.value)
			})),
		bandDated: dated.results
			.filter((r) => text(r.field).startsWith('job:'))
			.map((r) => ({
				date: text(r.on_date),
				type: text(r.type),
				job: text(r.field).slice(4),
				need: Number(r.value)
			})),
		bandTypeJobs,
		places: places.results.map((r): Place => ({
			id: text(r.id),
			name: text(r.name),
			retired: r.retired_at != null,
			version: Number(r.version)
		})),
		types: types.results.map((r): ServiceType => ({
			key: text(r.key) as ServiceKey,
			name: text(r.name),
			placeId: text(r.place_id),
			streamed: Number(r.streamed) === 1,
			time: text(r.time),
			repeat: text(r.repeat_rule) || 'weekly',
			repeatFrom: text(r.repeat_from),
			retired: r.retired_at != null,
			version: Number(r.version)
		})),
		bandJobs: jobs.results
			.filter((r) => text(r.team) === 'worship')
			.map((r): BandJob => ({
				key: text(r.key),
				name: text(r.name),
				part: text(r.part),
				sort: Number(r.sort),
				retired: r.retired_at != null,
				version: Number(r.version)
			})),
		jobs: jobs.results
			.filter((r) => text(r.team) !== 'worship')
			.map((r): Job => ({
				key: text(r.key),
				team: text(r.team),
				name: text(r.name),
				hue: text(r.hue) as JobHue,
				icon: text(r.icon) as JobIconName,
				arriveMinutes: Number(r.arrive_minutes),
				dayWide: Number(r.day_wide) === 1,
				retired: r.retired_at != null,
				retiredOn: churchDay(r.retired_at),
				version: Number(r.version)
			}))
	};
}

/**
 * A retired job's name and the church day it was retired, or null when it is in use. Its seats
 * cannot be filled on any date after that day (they are hidden there, `hideRetiredSeats`).
 */
export async function retiredJob(
	db: D1Database,
	key: string
): Promise<{ name: string; on: string } | null> {
	const r = await db
		.prepare(`SELECT name, retired_at FROM jobs WHERE key = ? AND retired_at IS NOT NULL`)
		.bind(key)
		.first<{ name: string; retired_at: string }>();
	return r ? { name: r.name, on: churchDay(r.retired_at) } : null;
}

/**
 * For each job, how many dates after `today` have someone on it (AV seats and Photo and Video),
 * so a leader knows who stopping it takes off the rota. Counts only.
 */
export async function upcomingByJob(
	db: D1Database,
	today: string
): Promise<Record<string, number>> {
	const [av, creative] = await db.batch([
		db
			.prepare(
				`SELECT a.slot AS slot, s.date AS date FROM assignments a
				 JOIN av_sundays s ON s.service_id = a.service_id
				 WHERE s.date > ?1 AND s.archived_at IS NULL AND trim(a.person) NOT IN ('', '—')
				   AND ${rotaSeats('a.slot')}`
			)
			.bind(today),
		db
			.prepare(
				// The date from a table that holds one, never from the id (a repeat's id is `rep` and hex).
				// A seat with no real date is not a date to come, so it is not counted.
				`SELECT a.slot AS slot, ifnull(s.date, v.date) AS date
				 FROM assignments a LEFT JOIN av_sundays s ON s.service_id = a.service_id
				 LEFT JOIN services v ON v.id = a.service_id
				 WHERE a.slot IN ('photo', 'video') AND trim(a.person) NOT IN ('', '—')
				   AND ifnull(s.date, v.date) > ?1
				   AND ifnull(s.date, v.date) GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`
			)
			.bind(today)
	]);
	const dates = new Map<string, Set<string>>();
	for (const r of [...av.results, ...creative.results] as { slot: string; date: string }[]) {
		const job = parseSlot(r.slot)?.job;
		if (!job) continue;
		if (!dates.has(job)) dates.set(job, new Set());
		dates.get(job)!.add(r.date);
	}
	return Object.fromEntries([...dates].map(([job, d]) => [job, d.size]));
}

/**
 * A stamp of the job list's retiring: the rota mirror is rebuilt when a job is retired or brought
 * back, so its seats leave or come back on every later date (`hideRetiredSeats`).
 */
export async function jobsStamp(db: D1Database): Promise<string> {
	const r = await db
		.prepare(
			`SELECT group_concat(key || '@' || retired_at, ',') AS s
			 FROM (SELECT key, retired_at FROM jobs WHERE retired_at IS NOT NULL ORDER BY key)`
		)
		.first<{ s: string | null }>();
	return r?.s ? `retired:${r.s}` : '';
}

/**
 * Read it and make it the current one. Never an error: a failed read keeps the last one this Worker
 * read (an email run started by another request may be using it), or the code default when there is
 * none, where a job added in the hub is nobody's (`slotTeam`).
 */
export async function loadCatalog(db: D1Database | undefined): Promise<Catalog> {
	let next = DEFAULT_CATALOG;
	try {
		if (db) next = await readCatalog(db);
	} catch (e) {
		console.error('[catalog] read failed', (e as Error).message);
		next = catalog();
	}
	setCatalog(next);
	return next;
}

type CatalogAction = Extract<
	Action,
	{
		action:
			| 'addPlace'
			| 'renamePlace'
			| 'movePlace'
			| 'retirePlace'
			| 'setServiceType'
			| 'setServiceWhen'
			| 'putBack'
			| 'addService'
			| 'setServiceRepeat'
			| 'retireService'
			| 'setTypeJobs'
			| 'addJob'
			| 'setJob'
			| 'moveJob'
			| 'retireJob';
	}
>;
const ACTIONS = new Set([
	'addPlace',
	'renamePlace',
	'movePlace',
	'retirePlace',
	'setServiceType',
	'setServiceWhen',
	'putBack',
	'addService',
	'setServiceRepeat',
	'retireService',
	'setTypeJobs',
	'addJob',
	'setJob',
	'moveJob',
	'retireJob'
]);
const isCatalogAction = (a: Action): a is CatalogAction => ACTIONS.has(a.action);

export interface Ctx {
	db: D1Database;
	at: string;
	by: string;
}

const ok = (): ActionResult => ({ ok: true, version: 'hub' });
const invalid = (message: string): ActionResult => ({ ok: false, reason: 'invalid', message });
const gone = (message: string): ActionResult => ({ ok: false, reason: 'not_found', message });
const stale = (current: unknown): ActionResult => ({ ok: false, reason: 'stale', current });

export function history(
	c: Ctx,
	area: 'places' | 'types',
	key: string,
	field: string,
	was: string | null,
	is: string
) {
	return c.db
		.prepare(
			`INSERT INTO catalogue_history (at, who, area, row_key, field, old_value, new_value)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
		)
		.bind(c.at, c.by, area, key, field, was, is);
}

const clean = (v: unknown) => text(v).replace(/\s+/g, ' ').trim();

/** The message when `name` cannot be a place's name (`id`: the place keeping its own). */
function placeProblem(cat: Catalog, name: string, id?: string): string | null {
	if (!name || name.length > CATALOG_LIMITS.place || name.includes(','))
		return `A place name is 1 to ${CATALOG_LIMITS.place} characters, with no comma.`;
	const same = cat.places.find((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase());
	if (!same) return null;
	return same.retired
		? 'A place no longer used has that name. Bring it back instead.'
		: 'There is already a place with that name.';
}

async function addPlace(c: Ctx, cat: Catalog, raw: string): Promise<ActionResult> {
	const name = clean(raw);
	const bad = placeProblem(cat, name);
	if (bad) return invalid(bad);
	if (cat.places.length >= CATALOG_LIMITS.places) return invalid('That is a lot of places.');
	const id = crypto.randomUUID();
	await c.db.batch([
		c.db
			.prepare(
				`INSERT INTO places (id, name, sort, changed_at, changed_by)
				 VALUES (?1, ?2, (SELECT ifnull(max(sort), -1) + 1 FROM places), ?3, ?4)`
			)
			.bind(id, name, c.at, c.by),
		history(c, 'places', id, 'added', null, name)
	]);
	return ok();
}

/** The tables that keep a room as its words: a rename carries them along. */
const ROOM_TABLES = ['gear', 'library_items', 'gear_maps', 'gear_upkeep'];

async function renamePlace(
	c: Ctx,
	cat: Catalog,
	id: string,
	raw: string,
	expected: string | undefined
): Promise<ActionResult> {
	const p = cat.places.find((x) => x.id === id);
	if (!p) return gone('That place is not in the list.');
	const name = clean(raw);
	if (expected !== undefined && clean(expected) !== p.name) return stale(p.name);
	if (name === p.name) return ok();
	const bad = placeProblem(cat, name, id);
	if (bad) return invalid(bad);
	const res = await c.db
		.prepare(
			`UPDATE places SET name = ?1, version = version + 1, changed_at = ?2, changed_by = ?3
			 WHERE id = ?4 AND version = ?5`
		)
		.bind(name, c.at, c.by, id, p.version)
		.run();
	if (!res.meta.changes) return stale(p.name);
	await c.db.batch([
		history(c, 'places', id, 'name', p.name, name),
		// Events in the saved place, and older ones that only have its words.
		c.db
			.prepare(`UPDATE events SET place = ?1 WHERE place_id = ?2 OR (place_id = '' AND place = ?3)`)
			.bind(name, id, p.name),
		...ROOM_TABLES.map((t) =>
			c.db.prepare(`UPDATE OR IGNORE ${t} SET room = ?1 WHERE room = ?2`).bind(name, p.name)
		)
	]);
	return ok();
}

/** One place up or down among those in use; the whole list is renumbered. */
async function movePlace(c: Ctx, cat: Catalog, id: string, dir: -1 | 1): Promise<ActionResult> {
	const inUse = cat.places.filter((p) => !p.retired);
	const i = inUse.findIndex((p) => p.id === id);
	const j = i + dir;
	if (i < 0) return gone('That place is not in the list.');
	if (j < 0 || j >= inUse.length) return ok();
	[inUse[i], inUse[j]] = [inUse[j], inUse[i]];
	const order = [...inUse, ...cat.places.filter((p) => p.retired)];
	await c.db.batch([
		...order.map((p, sort) =>
			c.db.prepare(`UPDATE places SET sort = ?1 WHERE id = ?2`).bind(sort, p.id)
		),
		history(c, 'places', id, 'moved', String(i + 1), String(j + 1))
	]);
	return ok();
}

async function retirePlace(
	c: Ctx,
	cat: Catalog,
	id: string,
	retired: boolean
): Promise<ActionResult> {
	const p = cat.places.find((x) => x.id === id);
	if (!p) return gone('That place is not in the list.');
	if (p.retired === retired) return ok();
	// A service meets there now, later from a date, or on a date still to come.
	const today = churchDay(c.at);
	const used = cat.types.find(
		(t) =>
			(valueOn(cat, t.key, 'place', today) ?? t.placeId) === id ||
			[...(cat.changes ?? []), ...(cat.dated ?? [])].some(
				(x) =>
					x.type === t.key &&
					x.field === 'place' &&
					x.value === id &&
					('from' in x ? x.from : x.date) >= today
			)
	);
	if (retired && used)
		return invalid(`${used.name} meets there. Give that service another place first.`);
	if (retired) {
		const event = await c.db
			.prepare(
				`SELECT title FROM events WHERE status = 'open' AND date >= ?2
				   AND (place_id = ?1 OR (place_id = '' AND lower(trim(place)) = ?3)) ORDER BY date LIMIT 1`
			)
			.bind(id, today, p.name.toLowerCase())
			.first<{ title: string }>();
		if (event) return invalid(`${event.title} is there. Move that event first.`);
	}
	await c.db.batch([
		c.db
			.prepare(
				`UPDATE places SET retired_at = ?1, version = version + 1, changed_at = ?2,
				   changed_by = ?3 WHERE id = ?4`
			)
			.bind(retired ? c.at : null, c.at, c.by, id),
		history(c, 'places', id, 'retired', p.retired ? 'yes' : 'no', retired ? 'yes' : 'no')
	]);
	return ok();
}

async function setServiceType(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'setServiceType' }>
): Promise<ActionResult> {
	const t = cat.types.find((x) => x.key === a.key);
	if (!t) return gone('That service is not in the hub.');
	if (a.version !== t.version) return stale(t.name);
	const name = clean(a.name);
	const bad = serviceNameProblem(cat, name, t.key);
	if (bad) return invalid(bad);
	// The first two keep their times in Setup, around the swap date.
	const added = ADDED_SERVICE_KEY.test(t.key);
	const time = added && a.time !== undefined ? hubTime(a.time) : t.time;
	if (time === null) return invalid('A service starts at 7:00 am or later.');
	const placeId = a.placeId ?? t.placeId;
	const wrong = placeId !== t.placeId && placeProblemFor(cat, placeId);
	if (wrong) return invalid(wrong);
	const changes = (
		[
			['name', t.name, name],
			['place_id', t.placeId, placeId],
			['streamed', t.streamed ? '1' : '0', a.streamed ? '1' : '0'],
			['time', t.time, time]
		] as const
	).filter(([, was, is]) => was !== is);
	if (!changes.length) return ok();
	const res = await c.db
		.prepare(
			`UPDATE service_types SET name = ?1, place_id = ?2, streamed = ?3, time = ?4,
			   version = version + 1, changed_at = ?5, changed_by = ?6 WHERE key = ?7 AND version = ?8`
		)
		.bind(name, placeId, a.streamed ? 1 : 0, time, c.at, c.by, t.key, t.version)
		.run();
	if (!res.meta.changes) return stale(t.name);
	await c.db.batch(changes.map(([f, was, is]) => history(c, 'types', t.key, f, was, is)));
	return ok();
}

/** The message when a service cannot be given this place ('' is "no place set"). */
export function placeProblemFor(cat: Catalog, id: string): string | null {
	const place = cat.places.find((p) => p.id === id);
	if (id && !place) return 'Pick a place from the list.';
	return place?.retired ? 'That place is no longer used.' : null;
}

/** A coming Sunday, or null. */
export const comingSunday = (c: Ctx, day: string | undefined): string | null =>
	day && isDay(day) && day >= churchDay(c.at) && sundayFrom(day) === day ? day : null;

const NOT_A_SUNDAY = 'Pick a Sunday that is not past.';

/** The ordinary dates on the rota from a date, each with its seats. */
export async function readComingRows(
	db: D1Database,
	from: string
): Promise<(DatedRow & { id: string; slots: Record<string, string> })[]> {
	const { results } = await db
		.prepare(
			`SELECT d.service_id AS id, d.date, a.slot, a.person
			 FROM av_sundays d JOIN assignments a ON a.service_id = d.service_id
			 WHERE d.special = 0 AND d.archived_at IS NULL AND d.date >= ?1
			   AND ${avSeats('a.slot')} ORDER BY d.date`
		)
		.bind(from)
		.all<{ id: string; date: string; slot: string; person: string }>();
	const rows = new Map<string, DatedRow & { id: string; slots: Record<string, string> }>();
	for (const r of results) {
		let row = rows.get(r.id);
		if (!row) rows.set(r.id, (row = { id: r.id, date: r.date, slots: {} }));
		row.slots[r.slot] = r.person;
	}
	return [...rows.values()];
}

/** Which dates each seat opens and closes on, written together. */
export class SeatChanges {
	open = new Map<string, string[]>();
	close = new Map<string, string[]>();
	add(id: string, r: Reshape) {
		for (const slot of r.open) this.open.set(slot, [...(this.open.get(slot) ?? []), id]);
		for (const slot of r.close) this.close.set(slot, [...(this.close.get(slot) ?? []), id]);
	}
	/** Opening: a seat marked "not needed" opens again, one never there is made. Closing: empty only. */
	statements(c: Ctx) {
		const mark = (slot: string, ids: string[], from: string, to: string) =>
			c.db
				.prepare(
					`UPDATE assignments SET person = ?3, version = version + 1, changed_at = ?4,
					   changed_by = ?5
					 WHERE slot = ?2 AND person = ?6 AND service_id IN (SELECT value FROM json_each(?1))
					   AND ${avSeats()}`
				)
				.bind(JSON.stringify(ids), slot, to, c.at, c.by, from);
		return [
			...[...this.open].flatMap(([slot, ids]) => [
				mark(slot, ids, NOT_NEEDED, ''),
				openSeat(c, slot, ids)
			]),
			...[...this.close].map(([slot, ids]) => mark(slot, ids, '', NOT_NEEDED))
		];
	}
}

/** A value from a date on: that date's change is set, and any change after it takes it too. */
export function changeFrom(c: Ctx, type: string, field: string, from: string, value: string) {
	return [
		c.db
			.prepare(
				`INSERT INTO service_changes (type, field, from_date, value, changed_at, changed_by)
				 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
				 ON CONFLICT (type, field, from_date) DO UPDATE SET value = ?4, changed_at = ?5,
				   changed_by = ?6`
			)
			.bind(type, field, from, value, c.at, c.by),
		c.db
			.prepare(
				`UPDATE service_changes SET value = ?4, changed_at = ?5, changed_by = ?6
				 WHERE type = ?1 AND field = ?2 AND from_date > ?3`
			)
			.bind(type, field, from, value, c.at, c.by)
	];
}

/** A service's time or place for one date, or for that date and every later one. */
async function setServiceWhen(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'setServiceWhen' }>
): Promise<ActionResult> {
	const t = cat.types.find((x) => x.key === a.key);
	if (!t || t.retired) return gone('That service is not in the hub.');
	if (a.version !== t.version) return stale(t.name);
	const date = comingSunday(c, a.date);
	if (!date) return invalid(NOT_A_SUNDAY);
	if (a.scope !== 'date' && a.scope !== 'later') return invalid('Say which dates.');
	const values: ['time' | 'place', string][] = [];
	if (a.time !== undefined) {
		const time = hubTime(a.time);
		if (!time) return invalid('A service starts at 7:00 am or later.');
		values.push(['time', time]);
	}
	if (a.placeId !== undefined) {
		const wrong = placeProblemFor(cat, a.placeId);
		if (wrong) return invalid(wrong);
		values.push(['place', a.placeId]);
	}
	if (!values.length) return ok();
	const res = await c.db
		.prepare(
			`UPDATE service_types SET version = version + 1, changed_at = ?1, changed_by = ?2
			 WHERE key = ?3 AND version = ?4`
		)
		.bind(c.at, c.by, t.key, t.version)
		.run();
	if (!res.meta.changes) return stale(t.name);
	await c.db.batch(
		values.flatMap(([field, value]) => [
			...(a.scope === 'date'
				? [
						c.db
							.prepare(
								`INSERT INTO date_changes (on_date, type, field, value, changed_at, changed_by)
								 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
								 ON CONFLICT (on_date, type, field) DO UPDATE SET value = ?4, changed_at = ?5,
								   changed_by = ?6`
							)
							.bind(date, t.key, field, value, c.at, c.by)
					]
				: changeFrom(c, t.key, field, date, value)),
			// Later dates with their own keep it, unless the leader said to change those too.
			...(a.scope === 'later' && a.includeChanged
				? [
						c.db
							.prepare(`DELETE FROM date_changes WHERE type = ?1 AND field = ?2 AND on_date >= ?3`)
							.bind(t.key, field, date)
					]
				: []),
			history(
				c,
				'types',
				t.key,
				field,
				null,
				`${value}, ${a.scope === 'date' ? 'on' : 'from'} ${date}`
			)
		])
	);
	return ok();
}

/** One date goes back to what its service usually has. People on an extra seat stay on it. */
async function putBack(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'putBack' }>
): Promise<ActionResult> {
	const t = cat.types.find((x) => x.key === a.type);
	if (!t) return gone('That service is not in the hub.');
	const date = comingSunday(c, a.date);
	if (!date) return invalid(NOT_A_SUNDAY);
	const seats = new SeatChanges();
	const teams = new Set(a.teams);
	for (const row of (await readComingRows(c.db, date)).filter((r) => r.date === date))
		for (const d of changedJobs(cat, t.key, row))
			if (teams.has(cat.jobs.find((j) => j.key === d.job)!.team))
				seats.add(row.id, reshape(row, t.key, d.job, d.usual));
	await c.db.batch([
		c.db
			.prepare(
				`DELETE FROM date_changes WHERE on_date = ?1 AND type = ?2 AND field IN ('time', 'place')`
			)
			.bind(date, t.key),
		...(teams.has('worship')
			? [
					c.db
						.prepare(
							`DELETE FROM date_changes WHERE on_date = ?1 AND type = ?2 AND field LIKE 'job:%'`
						)
						.bind(date, t.key)
				]
			: []),
		...seats.statements(c),
		history(c, 'types', t.key, 'put back', null, date)
	]);
	if (teams.has('worship')) await syncBandSeats(c.db, { from: date, by: c.by, at: c.at });
	return ok();
}

/** The message when `name` cannot be a service's name (`key`: the service keeping its own). */
function serviceNameProblem(cat: Catalog, name: string, key?: string): string | null {
	if (!SERVICE_NAME.test(name)) return 'A service name is 1 to 30 letters or numbers, no comma.';
	const lower = name.toLowerCase();
	// The two stored words mean their own service, whatever it is called now.
	const reserved = DEFAULT_CATALOG.types.filter((x) => x.key !== key);
	const others = [...cat.types.filter((x) => x.key !== key), ...reserved];
	if (lower.startsWith('both') || others.some((x) => x.name.toLowerCase() === lower))
		return 'Each service needs a different name.';
	return null;
}

const newServiceKey = () =>
	`svc${[...crypto.getRandomValues(new Uint8Array(3))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;

/** The ordinary Sundays on the rota from a date (never a past one). */
async function sundaysFrom(c: Ctx, from: string): Promise<{ id: string; date: string }[]> {
	const { results } = await c.db
		.prepare(
			`SELECT service_id AS id, date FROM av_sundays
			 WHERE special = 0 AND archived_at IS NULL AND date >= ?1 ORDER BY date`
		)
		.bind(from)
		.all<{ id: string; date: string }>();
	return results;
}

/** One empty seat of a service on each of these Sundays; a seat already there stays. */
function openSeat(c: Ctx, slot: string, ids: string[]) {
	return c.db
		.prepare(
			`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
			 SELECT value, ?2, '', ?3, ?4 FROM json_each(?1) WHERE true
			 ON CONFLICT (service_id, slot) DO NOTHING`
		)
		.bind(JSON.stringify(ids), slot, c.at, c.by);
}

/** The Sunday on or after a day. */
function sundayFrom(day: string): string {
	const d = new Date(`${day}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
	return d.toISOString().slice(0, 10);
}

/** A regular service's rule: every week, every other week, or some Sundays of the month. */
const sundayRule = (rule: string): boolean => isRule(rule) && !rule.startsWith('yearly');

/** The seats a service's own numbers ask for. */
const typeSeats = (list: readonly TypeJob[], key: ServiceKey) =>
	list
		.filter((x) => x.type === key)
		.flatMap((x) => Array.from({ length: x.need }, (_, i) => slotKeyFor(key, x.job, i + 1)));

/**
 * Which Sundays an added service is on, from a date: Sundays it newly has open their places,
 * Sundays it no longer has lose their empty ones. Refused while anyone is on one of those, so
 * nobody is dropped without knowing. Earlier Sundays never change.
 */
async function setServiceRepeat(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'setServiceRepeat' }>
): Promise<ActionResult> {
	const t = cat.types.find((x) => x.key === a.key);
	if (!t || !ADDED_SERVICE_KEY.test(t.key) || t.retired)
		return gone('That service is every Sunday.');
	if (a.version !== t.version) return stale(t.name);
	if (!sundayRule(a.rule)) return invalid('Pick how often it is.');
	const today = churchDay(c.at);
	if (!isDay(a.from) || a.from < today) return invalid('Start it on a date that is not past.');
	const start = sundayFrom(a.from);
	const rows = await sundaysFrom(c, start);
	// Every Sunday it has a place on now, from that date.
	const { results } = await c.db
		.prepare(
			`SELECT d.service_id AS id, d.date, max(a.person NOT IN ('', '—')) AS held
			 FROM assignments a JOIN av_sundays d ON d.service_id = a.service_id
			 WHERE d.special = 0 AND d.archived_at IS NULL AND d.date >= ?1 AND a.slot LIKE ?2
			   AND a.person != '—' AND ${rotaSeats('a.slot')} GROUP BY d.service_id`
		)
		.bind(start, `${t.key}:%`)
		.all<{ id: string; date: string; held: number }>();
	const has = new Map(results.map((r) => [r.id, r]));
	const wanted = rows.filter((r) => ruleHas(a.rule, start, r.date));
	const keep = new Set(wanted.map((r) => r.id));
	const dropped = results.filter((r) => !keep.has(r.id));
	const held = dropped.filter((r) => r.held);
	if (held.length)
		return invalid(
			`People are on it on ${held
				.map((r) => r.date)
				.sort()
				.slice(0, 4)
				.join(', ')}. Take them off first.`
		);
	const opened = wanted.filter((r) => !has.has(r.id)).map((r) => r.id);
	// Each date gets the numbers usual then.
	const onDates = new Map<string, string[]>();
	for (const r of wanted.filter((x) => !has.has(x.id)))
		for (const slot of typeSeats(typeJobsOn(cat, cat.typeJobs, r.date), t.key))
			onDates.set(slot, [...(onDates.get(slot) ?? []), r.id]);
	const seats = [...onDates.keys()];
	const res = await c.db
		.prepare(
			`UPDATE service_types SET repeat_rule = ?1, repeat_from = ?2, version = version + 1,
			   changed_at = ?3, changed_by = ?4 WHERE key = ?5 AND version = ?6`
		)
		.bind(a.rule, start, c.at, c.by, t.key, t.version)
		.run();
	if (!res.meta.changes) return stale(t.name);
	await c.db.batch([
		// Off: empty places are marked not needed. On again: they open.
		c.db
			.prepare(
				`UPDATE assignments SET person = '—', version = version + 1, changed_at = ?3,
				   changed_by = ?4
				 WHERE person = '' AND slot LIKE ?2 AND service_id IN (SELECT value FROM json_each(?1))
				   AND ${rotaSeats()}`
			)
			.bind(JSON.stringify(dropped.map((r) => r.id)), `${t.key}:%`, c.at, c.by),
		c.db
			.prepare(
				`UPDATE assignments SET person = '', version = version + 1, changed_at = ?3,
				   changed_by = ?4
				 WHERE person = '—' AND slot IN (SELECT value FROM json_each(?2))
				   AND service_id IN (SELECT value FROM json_each(?1)) AND ${rotaSeats()}`
			)
			.bind(JSON.stringify(opened), JSON.stringify(seats), c.at, c.by),
		...seats.map((slot) => openSeat(c, slot, onDates.get(slot)!)),
		history(c, 'types', t.key, 'repeat', t.repeat ?? 'weekly', `${a.rule}, from ${start}`)
	]);
	return ok();
}

async function addService(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'addService' }>
): Promise<ActionResult> {
	const name = clean(a.name);
	const bad = serviceNameProblem(cat, name);
	if (bad) return invalid(bad);
	if (cat.types.filter((t) => !t.retired).length >= CATALOG_LIMITS.services)
		return invalid('That is a lot of services.');
	const time = hubTime(a.time ?? '');
	if (!time) return invalid('A service starts at 7:00 am or later.');
	const today = churchDay(c.at);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(a.from) || a.from < today)
		return invalid('Start it on a date that is not past.');
	const place = cat.places.find((p) => p.id === a.placeId);
	if (a.placeId && (!place || place.retired)) return invalid('Pick a place from the list.');
	const counts: [string, number][] = [];
	for (const [key, need] of Object.entries(a.counts ?? {})) {
		const j = cat.jobs.find((x) => x.key === key);
		if (!j || j.retired || j.dayWide || !isLeaderTeam(j.team))
			return gone('That job is not in the list.');
		if (!Number.isInteger(need) || need < 0 || need > TYPE_JOB_MAX)
			return invalid(`${j.name} needs 0 to ${TYPE_JOB_MAX} people.`);
		if (need) counts.push([key, need]);
	}
	if (!counts.length) return invalid('Give it at least one job.');
	const rule = a.repeat || 'weekly';
	if (!sundayRule(rule)) return invalid('Pick how often it is.');
	const start = sundayFrom(a.from);
	const dates = (await sundaysFrom(c, start))
		.filter((r) => ruleHas(rule, start, r.date))
		.map((r) => r.id);
	const key = newServiceKey();
	await c.db.batch([
		c.db
			.prepare(
				`INSERT INTO service_types (key, name, place_id, streamed, time, sort, changed_at,
				   changed_by, repeat_rule, repeat_from)
				 VALUES (?1, ?2, ?3, ?4, ?5, (SELECT ifnull(max(sort), -1) + 1 FROM service_types),
				   ?6, ?7, ?8, ?9)`
			)
			.bind(key, name, a.placeId, a.streamed ? 1 : 0, time, c.at, c.by, rule, start),
		...counts.map(([job, need], sort) =>
			c.db
				.prepare(
					`INSERT INTO type_jobs (type, job, need, sort, changed_at, changed_by)
					 VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
				)
				.bind(key, job, need, sort, c.at, c.by)
		),
		...counts.flatMap(([job, need]) =>
			Array.from({ length: need }, (_, i) => openSeat(c, slotKeyFor(key, job, i + 1), dates))
		),
		history(c, 'types', key, 'added', null, `${name}, from ${a.from}`)
	]);
	return ok();
}

/**
 * Stopping an added service takes its empty places off later Sundays; past ones keep it. Refused
 * while anyone is on it later, so nobody is dropped without knowing.
 */
async function retireService(
	c: Ctx,
	cat: Catalog,
	key: string,
	retired: boolean
): Promise<ActionResult> {
	const t = cat.types.find((x) => x.key === key);
	if (!t || !ADDED_SERVICE_KEY.test(key)) return gone('That service cannot be stopped.');
	if (t.retired === retired) return ok();
	const today = churchDay(c.at);
	const mine = `slot LIKE ?2 AND service_id IN (SELECT value FROM json_each(?1)) AND ${rotaSeats()}`;
	// Back on: only the Sundays its rule has.
	const later = (await sundaysFrom(c, today))
		.filter((r) => retired || runsOn(t, r.date))
		.map((r) => r.id);
	if (retired) {
		const { results } = await c.db
			.prepare(
				`SELECT DISTINCT d.date FROM assignments a JOIN av_sundays d ON d.service_id = a.service_id
				 WHERE d.date >= ?1 AND d.archived_at IS NULL AND a.slot LIKE ?2
				   AND a.person NOT IN ('', '—') AND ${rotaSeats('a.slot')} ORDER BY d.date LIMIT 4`
			)
			.bind(today, `${key}:%`)
			.all<{ date: string }>();
		if (results.length)
			return invalid(
				`People are on it on ${results.map((r) => r.date).join(', ')}. Take them off first.`
			);
	}
	await c.db.batch([
		c.db
			.prepare(
				`UPDATE service_types SET retired_at = ?1, version = version + 1, changed_at = ?2,
				   changed_by = ?3 WHERE key = ?4`
			)
			.bind(retired ? c.at : null, c.at, c.by, key),
		// Off: its empty places are hidden. Back: they open again, on Sundays still to come.
		c.db
			.prepare(
				`UPDATE assignments SET person = ?3, version = version + 1, changed_at = ?4,
				   changed_by = ?5 WHERE person = ?6 AND ${mine}`
			)
			.bind(JSON.stringify(later), `${key}:%`, retired ? '—' : '', c.at, c.by, retired ? '' : '—'),
		history(c, 'types', key, 'retired', t.retired ? 'yes' : 'no', retired ? 'yes' : 'no')
	]);
	return ok();
}

/**
 * How many of each of one team's jobs a service type needs. Without a scope only new dates read
 * it. With one, the leader chose "this date only" (that date's seats change, the type does not) or
 * "this and every later one" (the type changes from then, and so do later dates still at the usual
 * number). Past dates never change. `expected` is what the form showed.
 */
async function setTypeJobs(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'setTypeJobs' }>
): Promise<ActionResult> {
	if (a.team === 'worship') return setBandTypeJobs(c, cat, a);
	const t = cat.types.find((x) => x.key === a.type);
	if (!t) return gone('That service is not in the hub.');
	const date = a.scope ? comingSunday(c, a.date) : null;
	if (a.scope && !date) return invalid(NOT_A_SUNDAY);
	// With a scope the form shows what is usual on the next Sunday.
	const shown = a.scope ? sundayFrom(churchDay(c.at)) : '';
	const changes: { job: string; was: number; is: number }[] = [];
	for (const [key, need] of Object.entries(a.counts ?? {})) {
		const j = cat.jobs.find((x) => x.key === key);
		// A team added in the hub has jobs, not seats yet (docs/TEAMS-AS-DATA-AUDIT.md slice 6).
		if (!j || j.team !== a.team || !isLeaderTeam(j.team))
			return gone('That job is not in the list.');
		if (j.retired) return invalid(`${j.name} is no longer used.`);
		if (j.dayWide) return invalid(`${j.name} is one for the whole Sunday, not for one service.`);
		if (!Number.isInteger(need) || need < 0 || need > TYPE_JOB_MAX)
			return invalid(`${j.name} needs 0 to ${TYPE_JOB_MAX} people.`);
		const was = a.scope ? needOn(cat, t.key, key, shown) : needOf(cat.typeJobs, t.key, key);
		if (a.expected?.[key] !== was) return stale(`${j.name} ${was}`);
		if (need !== was) changes.push({ job: key, was, is: need });
	}
	if (!changes.length) return ok();
	const seats = new SeatChanges();
	if (date) {
		const rows = await readComingRows(c.db, date);
		for (const row of rows.filter((r) => a.scope === 'later' || r.date === date)) {
			if (!typeOnDate(row, t.key)) continue;
			for (const { job, is } of changes) {
				// A later date with its own number keeps it, unless the leader said otherwise.
				const own = openSeatsOf(row, t.key, job).length !== needOn(cat, t.key, job, row.date);
				if (a.scope === 'later' && own && !a.includeChanged) continue;
				seats.add(row.id, reshape(row, t.key, job, is));
			}
		}
	}
	if (a.scope === 'date') {
		await c.db.batch([
			...seats.statements(c),
			...changes.map(({ job, was, is }) =>
				history(c, 'types', t.key, `job:${job}`, String(was), `${is}, on ${date}`)
			)
		]);
		return ok();
	}
	await c.db.batch([
		...seats.statements(c),
		...(a.scope === 'later'
			? changes.flatMap(({ job }) => [
					// What was usual before the first change, so earlier dates still know it.
					c.db
						.prepare(
							`INSERT INTO service_changes (type, field, from_date, value, changed_at, changed_by)
							 VALUES (?1, ?2, '', ?3, ?4, ?5) ON CONFLICT (type, field, from_date) DO NOTHING`
						)
						.bind(t.key, `job:${job}`, String(needOf(cat.typeJobs, t.key, job)), c.at, c.by)
				])
			: []),
		...changes.flatMap(({ job, was, is }) => [
			...(date ? changeFrom(c, t.key, `job:${job}`, date, String(is)) : []),
			c.db
				.prepare(
					`INSERT INTO type_jobs (type, job, need, sort, changed_at, changed_by)
					 VALUES (?1, ?2, ?3, (SELECT ifnull(max(sort), -1) + 1 FROM type_jobs WHERE type = ?1),
					   ?4, ?5)
					 ON CONFLICT (type, job) DO UPDATE SET need = ?3, changed_at = ?4, changed_by = ?5`
				)
				.bind(t.key, job, is, c.at, c.by),
			history(
				c,
				'types',
				t.key,
				`job:${job}`,
				String(was),
				date ? `${is}, from ${date}` : String(is)
			)
		])
	]);
	return ok();
}

/**
 * How many of each band seat a service type needs (`special`: special services, which have no
 * date scope). "This date only" is that date's own numbers; "this and every later one" changes
 * the type from then. The band desk's seats follow at once, and a held seat is never touched.
 */
async function setBandTypeJobs(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'setTypeJobs' }>
): Promise<ActionResult> {
	const special = a.type === 'special';
	const t = cat.types.find((x) => x.key === a.type && !x.retired);
	if (!special && !t) return gone('That service is not in the hub.');
	const scope = special ? undefined : a.scope;
	const date = scope ? comingSunday(c, a.date) : null;
	if (scope && !date) return invalid(NOT_A_SUNDAY);
	const shown = scope ? sundayFrom(churchDay(c.at)) : '';
	const numbers = bandNumbersOf(cat);
	const usual = (job: string, on: string) => usualBandNeed(numbers, a.type, job, on);
	const now = (job: string) => cat.bandTypeJobs?.find((x) => x.type === a.type && x.job === job);
	// A date may already have a number of its own: going back to the usual one is a change to it.
	const onDate = (job: string) =>
		numbers.dated.find((d) => d.type === a.type && d.date === date && d.positionId === job)
			?.needed ?? usual(job, date!);
	const changes: { job: string; was: number; is: number }[] = [];
	for (const [key, need] of Object.entries(a.counts ?? {})) {
		const j = (cat.bandJobs ?? []).find((x) => x.key === key);
		if (!j) return gone('That job is not in the list.');
		if (j.retired) return invalid(`${j.name} is no longer used.`);
		if (!Number.isInteger(need) || need < 0 || need > TYPE_JOB_MAX)
			return invalid(`${j.name} needs 0 to ${TYPE_JOB_MAX} people.`);
		const was = scope ? usual(key, shown) : (now(key)?.need ?? 0);
		if (a.expected?.[key] !== was) return stale(`${j.name} ${was}`);
		const here = scope === 'date' ? onDate(key) : was;
		if (need !== was || need !== here) changes.push({ job: key, was: here, is: need });
	}
	const optional = Object.entries(a.optional ?? {}).filter(
		([job, is]) => (now(job)?.optional ?? false) !== is
	);
	if (!changes.length && !optional.length) return ok();
	// A service that had no band at all and now has one is one the band is needed for.
	const startsBand =
		!special &&
		!(cat.bandTypeJobs ?? []).some((x) => x.type === a.type && x.need > 0) &&
		changes.some((x) => x.is > 0);
	const upsert = (job: string, need: number, opt: number | null) =>
		c.db
			.prepare(
				`INSERT INTO type_jobs (type, job, need, optional, changed_at, changed_by)
				 VALUES (?1, ?2, ?3, ifnull(?4, 0), ?5, ?6)
				 ON CONFLICT (type, job) DO UPDATE SET need = ?3, optional = ifnull(?4, optional),
				   changed_at = ?5, changed_by = ?6`
			)
			.bind(a.type, job, need, opt, c.at, c.by);
	const stmts: D1PreparedStatement[] = [];
	for (const { job, was, is } of changes) {
		const field = `job:${job}`;
		if (scope === 'date') {
			// The same as usual is not a change of its own.
			stmts.push(
				is === usual(job, date!)
					? c.db
							.prepare(`DELETE FROM date_changes WHERE on_date = ?1 AND type = ?2 AND field = ?3`)
							.bind(date, a.type, field)
					: c.db
							.prepare(
								`INSERT INTO date_changes (on_date, type, field, value, changed_at, changed_by)
								 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
								 ON CONFLICT (on_date, type, field) DO UPDATE SET value = ?4, changed_at = ?5,
								   changed_by = ?6`
							)
							.bind(date, a.type, field, String(is), c.at, c.by)
			);
		} else {
			if (scope === 'later') {
				// What was usual before the first change, so earlier dates still know it.
				stmts.push(
					c.db
						.prepare(
							`INSERT INTO service_changes (type, field, from_date, value, changed_at, changed_by)
							 VALUES (?1, ?2, '', ?3, ?4, ?5) ON CONFLICT (type, field, from_date) DO NOTHING`
						)
						.bind(a.type, field, String(now(job)?.need ?? 0), c.at, c.by),
					...changeFrom(c, a.type, field, date!, String(is))
				);
				if (a.includeChanged)
					stmts.push(
						c.db
							.prepare(`DELETE FROM date_changes WHERE type = ?1 AND field = ?2 AND on_date >= ?3`)
							.bind(a.type, field, date)
					);
			}
			stmts.push(upsert(job, is, null));
		}
		stmts.push(
			history(
				c,
				'types',
				a.type,
				field,
				String(was),
				scope ? `${is}, ${scope === 'date' ? 'on' : 'from'} ${date}` : String(is)
			)
		);
	}
	for (const [job, is] of optional) {
		const changed = changes.find((x) => x.job === job);
		// A date's own number does not change the type's: keep its usual need beside the tick.
		const need = changed && scope !== 'date' ? changed.is : (now(job)?.need ?? 0);
		stmts.push(upsert(job, need, is ? 1 : 0));
	}
	await c.db.batch(stmts);
	await syncBandSeats(c.db, {
		from: churchDay(c.at),
		by: c.by,
		at: c.at,
		...(startsBand ? { needed: { type: a.type, date: scope === 'date' ? date! : '' } } : {})
	});
	return ok();
}

function jobHistory(c: Ctx, key: string, field: string, was: string | null, is: string) {
	return c.db
		.prepare(
			`INSERT INTO job_history (at, who, job_key, field, old_value, new_value)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
		)
		.bind(c.at, c.by, key, field, was, is);
}

interface JobWords {
	name: string;
	hue: string;
	icon: string;
	arriveMinutes: number;
	dayWide: boolean;
}

/** The message when these cannot be a job's words (`key`: the job keeping its own name). */
function jobProblem(cat: Catalog, team: string, j: JobWords, key?: string): string | null {
	const name = j.name;
	if (!name || name.length > CATALOG_LIMITS.job || !/^[\p{L}\d '&.-]+$/u.test(name))
		return `A job name is 1 to ${CATALOG_LIMITS.job} letters or numbers, no comma.`;
	const lower = name.toLowerCase();
	const same = cat.jobs.find((x) => x.key !== key && x.name.toLowerCase() === lower);
	if (same)
		return same.retired
			? 'A job no longer used has that name. Bring it back instead.'
			: 'There is already a job with that name.';
	// Another rota job's stored word ("Sound", "ProPresenter") must keep meaning that job.
	const meant = jobNamed(name);
	if (meant && meant !== key && onSundayRota(meant)) return 'That word already means another job.';
	if (!jobHues(team).includes(j.hue as JobHue)) return 'Pick a colour from the list.';
	if (!(JOB_ICON_CHOICES as readonly string[]).includes(j.icon))
		return 'Pick an icon from the list.';
	const m = j.arriveMinutes;
	if (!Number.isInteger(m) || m < 0 || m > CATALOG_LIMITS.arrive)
		return `Arrive is 0 to ${CATALOG_LIMITS.arrive} minutes early.`;
	return null;
}

/** The message when these cannot be a band job's words (`key`: the job keeping its own name). */
function bandJobProblem(cat: Catalog, name: string, part: string, key?: string): string | null {
	// The band's names may hold a slash or brackets ("Piano/Keys").
	if (
		name.length < 2 ||
		name.length > CATALOG_LIMITS.bandJob ||
		!/^[\p{L}\d '&.,/()+-]+$/u.test(name)
	)
		return `A job name is 2 to ${CATALOG_LIMITS.bandJob} letters or numbers.`;
	const same = (cat.bandJobs ?? []).find(
		(x) => x.key !== key && x.name.toLowerCase() === name.toLowerCase()
	);
	if (same)
		return same.retired
			? 'A job no longer used has that name. Bring it back instead.'
			: 'There is already a job with that name.';
	return isPositionKind(part) ? null : 'Say whether it leads, sings or plays.';
}

async function addBandJob(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'addJob' }>
): Promise<ActionResult> {
	const name = clean(a.name);
	const part = a.part ?? 'instrument';
	const bad = bandJobProblem(cat, name, part);
	if (bad) return invalid(bad);
	if ((cat.bandJobs ?? []).length >= CATALOG_LIMITS.jobs) return invalid('That is a lot of jobs.');
	const key = crypto.randomUUID();
	await c.db.batch([
		c.db
			.prepare(
				`INSERT INTO jobs (key, team, name, sort, hue, icon, arrive_minutes, part, changed_at,
				   changed_by)
				 VALUES (?1, 'worship', ?2,
				   (SELECT ifnull(max(sort), 0) + 10 FROM jobs WHERE team = 'worship'),
				   '', 'music', 0, ?3, ?4, ?5)`
			)
			.bind(key, name, part, c.at, c.by),
		jobHistory(c, key, 'added', null, name)
	]);
	return ok();
}

async function setBandJob(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'setJob' }>
): Promise<ActionResult> {
	const j = (cat.bandJobs ?? []).find((x) => x.key === a.key);
	if (!j) return gone('That job is not in the list.');
	if (a.version !== j.version) return stale(j.name);
	const name = clean(a.name);
	const part = a.part ?? j.part;
	const bad = bandJobProblem(cat, name, part, j.key);
	if (bad) return invalid(bad);
	const changes = (
		[
			['name', j.name, name],
			['part', j.part, part]
		] as const
	).filter(([, was, is]) => was !== is);
	if (!changes.length) return ok();
	const res = await c.db
		.prepare(
			`UPDATE jobs SET name = ?1, part = ?2, version = version + 1, changed_at = ?3,
			   changed_by = ?4 WHERE key = ?5 AND version = ?6`
		)
		.bind(name, part, c.at, c.by, j.key, j.version)
		.run();
	if (!res.meta.changes) return stale(j.name);
	await c.db.batch(changes.map(([f, was, is]) => jobHistory(c, j.key, f, was, is)));
	return ok();
}

async function addJob(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'addJob' }>
): Promise<ActionResult> {
	if (a.team === 'worship') return addBandJob(c, cat, a);
	if (!hasJobList(a.team)) return invalid('That team has no job list.');
	const words: JobWords = {
		name: clean(a.name),
		hue: a.hue || jobHues(a.team)[0],
		icon: a.icon || 'sliders',
		arriveMinutes: a.arriveMinutes ?? 30,
		dayWide: Boolean(a.dayWide)
	};
	const bad = jobProblem(cat, a.team, words);
	if (bad) return invalid(bad);
	if (cat.jobs.length >= CATALOG_LIMITS.jobs) return invalid('That is a lot of jobs.');
	const key = crypto.randomUUID();
	await c.db.batch([
		c.db
			.prepare(
				`INSERT INTO jobs (key, team, name, sort, hue, icon, arrive_minutes, day_wide,
				   changed_at, changed_by)
				 VALUES (?1, ?2, ?3, (SELECT ifnull(max(sort), -1) + 1 FROM jobs WHERE team = ?2),
				   ?4, ?5, ?6, ?7, ?8, ?9)`
			)
			.bind(
				key,
				a.team,
				words.name,
				words.hue,
				words.icon,
				words.arriveMinutes,
				words.dayWide ? 1 : 0,
				c.at,
				c.by
			),
		jobHistory(c, key, 'added', null, words.name)
	]);
	return ok();
}

async function setJob(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'setJob' }>
): Promise<ActionResult> {
	if (a.team === 'worship') return setBandJob(c, cat, a);
	const j = cat.jobs.find((x) => x.key === a.key);
	if (!j || j.team !== a.team) return gone('That job is not in the list.');
	if (a.version !== j.version) return stale(j.name);
	// The six first jobs keep their whole-day rule (the rota's old seats); their colour and icon
	// are a leader's to pick like any job's, from the team's palette (jobProblem).
	const fixed = onSundayRota(j.key);
	const words: JobWords = {
		name: clean(a.name),
		hue: a.hue || j.hue,
		icon: a.icon || j.icon,
		arriveMinutes: a.arriveMinutes ?? j.arriveMinutes,
		dayWide: fixed ? j.dayWide : Boolean(a.dayWide)
	};
	const bad = jobProblem(cat, j.team, words, j.key);
	if (bad) return invalid(bad);
	const changes = (
		[
			['name', j.name, words.name],
			['hue', j.hue, words.hue],
			['icon', j.icon, words.icon],
			['arrive_minutes', String(j.arriveMinutes), String(words.arriveMinutes)],
			['day_wide', j.dayWide ? '1' : '0', words.dayWide ? '1' : '0']
		] as const
	).filter(([, was, is]) => was !== is);
	if (!changes.length) return ok();
	const res = await c.db
		.prepare(
			`UPDATE jobs SET name = ?1, hue = ?2, icon = ?3, arrive_minutes = ?4, day_wide = ?5,
			   version = version + 1, changed_at = ?6, changed_by = ?7 WHERE key = ?8 AND version = ?9`
		)
		.bind(
			words.name,
			words.hue,
			words.icon,
			words.arriveMinutes,
			words.dayWide ? 1 : 0,
			c.at,
			c.by,
			j.key,
			j.version
		)
		.run();
	if (!res.meta.changes) return stale(j.name);
	await c.db.batch([
		...changes.map(([f, was, is]) => jobHistory(c, j.key, f, was, is)),
		// Events still to come that call the role by the job's name follow it; past ones and a
		// name a leader chose ("Second camera") stay as they are.
		c.db
			.prepare(
				`UPDATE event_roles SET name = ?1 WHERE COALESCE(job, job_key) = ?2 AND name = ?3
				   AND event_id IN (SELECT id FROM events WHERE date >= ?4)`
			)
			.bind(words.name, j.key, j.name, churchDay(c.at))
	]);
	return ok();
}

/** One job up or down within its team's jobs in use; the team's list is renumbered. */
async function moveJob(
	c: Ctx,
	cat: Catalog,
	team: string,
	key: string,
	dir: -1 | 1
): Promise<ActionResult> {
	const mine: { key: string; retired: boolean }[] =
		team === 'worship' ? (cat.bandJobs ?? []) : cat.jobs.filter((x) => x.team === team);
	const inUse = mine.filter((x) => !x.retired);
	const i = inUse.findIndex((x) => x.key === key);
	const j = i + dir;
	if (i < 0) return gone('That job is not in the list.');
	if (j < 0 || j >= inUse.length) return ok();
	[inUse[i], inUse[j]] = [inUse[j], inUse[i]];
	const order = [...inUse, ...mine.filter((x) => x.retired)];
	await c.db.batch([
		...order.map((x, sort) =>
			c.db
				.prepare(`UPDATE jobs SET sort = ?1 WHERE key = ?2`)
				.bind(team === 'worship' ? (sort + 1) * 10 : sort, x.key)
		),
		jobHistory(c, key, 'moved', String(i + 1), String(j + 1))
	]);
	return ok();
}

async function retireJob(
	c: Ctx,
	cat: Catalog,
	team: string,
	key: string,
	retired: boolean
): Promise<ActionResult> {
	const j =
		team === 'worship'
			? (cat.bandJobs ?? []).find((x) => x.key === key)
			: cat.jobs.find((x) => x.key === key && x.team === team);
	if (!j) return gone('That job is not in the list.');
	if (j.retired === retired) return ok();
	// A band seat is not hidden like a Sunday one: clear the coming ones first.
	if (retired && team === 'worship' && (await bandSeatHeld(c.db, key, churchDay(c.at))))
		return invalid('Someone holds that seat on a coming service. Clear those seats first.');
	// Nothing on the Sunday rota is touched: a retired job's seats are hidden on every date after today
	// when the mirror is built (`hideRetiredSeats`), so "Bring back" puts every one of them back.
	await c.db.batch([
		c.db
			.prepare(
				`UPDATE jobs SET retired_at = ?1, version = version + 1, changed_at = ?2,
				   changed_by = ?3 WHERE key = ?4`
			)
			.bind(retired ? c.at : null, c.at, c.by, key),
		jobHistory(c, key, 'retired', j.retired ? 'yes' : 'no', retired ? 'yes' : 'no')
	]);
	return ok();
}

/** The places, services and jobs actions; null when it is some other action. */
export async function hubCatalogAction(
	db: D1Database,
	a: Action,
	now = new Date()
): Promise<ActionResult | null> {
	if (!isCatalogAction(a)) return null;
	const c: Ctx = { db, at: now.toISOString(), by: a.by };
	try {
		const cat = await readCatalog(db);
		let result: ActionResult;
		switch (a.action) {
			case 'addPlace':
				result = await addPlace(c, cat, a.name);
				break;
			case 'renamePlace':
				result = await renamePlace(c, cat, a.id, a.name, a.expected);
				break;
			case 'movePlace':
				result = await movePlace(c, cat, a.id, a.dir);
				break;
			case 'retirePlace':
				result = await retirePlace(c, cat, a.id, a.retired);
				break;
			case 'setServiceType':
				result = await setServiceType(c, cat, a);
				break;
			case 'setServiceWhen':
				result = await setServiceWhen(c, cat, a);
				break;
			case 'putBack':
				result = await putBack(c, cat, a);
				break;
			case 'addService':
				result = await addService(c, cat, a);
				break;
			case 'setServiceRepeat':
				result = await setServiceRepeat(c, cat, a);
				break;
			case 'retireService':
				result = await retireService(c, cat, a.key, a.retired);
				break;
			case 'setTypeJobs':
				result = await setTypeJobs(c, cat, a);
				break;
			case 'addJob':
				result = await addJob(c, cat, a);
				break;
			case 'setJob':
				result = await setJob(c, cat, a);
				break;
			case 'moveJob':
				result = await moveJob(c, cat, a.team, a.key, a.dir);
				break;
			case 'retireJob':
				result = await retireJob(c, cat, a.team, a.key, a.retired);
				break;
		}
		// The rest of this request (the mirror rewrite, the page that answers) reads the new words.
		if (result.ok) await loadCatalog(db);
		return result;
	} catch (e) {
		console.error('[catalog] write failed', (e as Error).message);
		return { ok: false, reason: 'error', message: 'The hub could not save that.' };
	}
}
