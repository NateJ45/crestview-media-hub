// Places and services in D1 (migration 0219): read them for the current request, and the writes,
// which only `callAction` reaches (sheet.ts). Every changed field gets a `catalogue_history` row;
// nothing is deleted. docs/REFERENCE.md "Places and services".
import {
	ADDED_SERVICE_KEY,
	DEFAULT_CATALOG,
	JOB_ICON_CHOICES,
	TEAM_HUES,
	TYPE_JOB_MAX,
	hubTime,
	jobNamed,
	needOf,
	onSundayRota,
	runsOn,
	setCatalog,
	type Catalog,
	type Job,
	type JobHue,
	type JobIconName,
	type Place,
	type ServiceKey,
	type ServiceType,
	type TypeJob
} from '#lib/catalog.js';
import { isDay, isRule, ruleHas } from '#lib/repeat-rule.js';
import type { Action, ActionResult } from '#lib/rota-types.js';
import { parseSlot, slotKeyFor } from '#lib/slots.js';

export const CATALOG_LIMITS = {
	place: 40,
	places: 40,
	job: 24,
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
			 ORDER BY type, sort, job`
		)
		.all<Row>();
	return results.map((r): TypeJob => ({
		type: text(r.type) as ServiceKey,
		job: text(r.job),
		need: Number(r.need)
	}));
}

export async function readCatalog(db: D1Database): Promise<Catalog> {
	const [places, types, jobs, typeJobs] = await Promise.all([
		db.prepare(`SELECT * FROM places ORDER BY sort, name`).all<Row>(),
		db.prepare(`SELECT * FROM service_types ORDER BY sort, key`).all<Row>(),
		db.prepare(`SELECT * FROM jobs ORDER BY team, sort, name`).all<Row>(),
		readTypeJobs(db)
	]);
	return {
		typeJobs,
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
		jobs: jobs.results.map((r): Job => ({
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
				 WHERE s.date > ?1 AND s.archived_at IS NULL AND trim(a.person) NOT IN ('', '—')`
			)
			.bind(today),
		db
			.prepare(
				`SELECT slot, date FROM creative_slots WHERE date > ?1 AND trim(person) NOT IN ('', '—')`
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

/** Read it and make it the current one. A failed read keeps the code default, never an error. */
export async function loadCatalog(db: D1Database | undefined): Promise<Catalog> {
	let next = DEFAULT_CATALOG;
	try {
		if (db) next = await readCatalog(db);
	} catch (e) {
		console.error('[catalog] read failed', (e as Error).message);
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

interface Ctx {
	db: D1Database;
	at: string;
	by: string;
}

const ok = (): ActionResult => ({ ok: true, version: 'hub' });
const invalid = (message: string): ActionResult => ({ ok: false, reason: 'invalid', message });
const gone = (message: string): ActionResult => ({ ok: false, reason: 'not_found', message });
const stale = (current: unknown): ActionResult => ({ ok: false, reason: 'stale', current });

function history(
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
	const used = cat.types.find((t) => t.placeId === id);
	if (retired && used)
		return invalid(`${used.name} meets there. Give that service another place first.`);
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
	const place = cat.places.find((p) => p.id === a.placeId);
	if (a.placeId && !place) return invalid('Pick a place from the list.');
	if (place?.retired && place.id !== t.placeId) return invalid('That place is no longer used.');
	const changes = (
		[
			['name', t.name, name],
			['place_id', t.placeId, a.placeId],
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
		.bind(name, a.placeId, a.streamed ? 1 : 0, time, c.at, c.by, t.key, t.version)
		.run();
	if (!res.meta.changes) return stale(t.name);
	await c.db.batch(changes.map(([f, was, is]) => history(c, 'types', t.key, f, was, is)));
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
const typeSeats = (cat: Catalog, key: ServiceKey) =>
	cat.typeJobs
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
			   AND a.person != '—' GROUP BY d.service_id`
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
	const seats = typeSeats(cat, t.key);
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
				 WHERE person = '' AND slot LIKE ?2 AND service_id IN (SELECT value FROM json_each(?1))`
			)
			.bind(JSON.stringify(dropped.map((r) => r.id)), `${t.key}:%`, c.at, c.by),
		c.db
			.prepare(
				`UPDATE assignments SET person = '', version = version + 1, changed_at = ?3,
				   changed_by = ?4
				 WHERE person = '—' AND slot IN (SELECT value FROM json_each(?2))
				   AND service_id IN (SELECT value FROM json_each(?1))`
			)
			.bind(JSON.stringify(opened), JSON.stringify(seats), c.at, c.by),
		...seats.map((slot) => openSeat(c, slot, opened)),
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
		if (!j || j.retired || j.dayWide) return gone('That job is not in the list.');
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
	const mine = `slot LIKE ?2 AND service_id IN (SELECT value FROM json_each(?1))`;
	// Back on: only the Sundays its rule has.
	const later = (await sundaysFrom(c, today))
		.filter((r) => retired || runsOn(t, r.date))
		.map((r) => r.id);
	if (retired) {
		const { results } = await c.db
			.prepare(
				`SELECT DISTINCT d.date FROM assignments a JOIN av_sundays d ON d.service_id = a.service_id
				 WHERE d.date >= ?1 AND d.archived_at IS NULL AND a.slot LIKE ?2
				   AND a.person NOT IN ('', '—') ORDER BY d.date LIMIT 4`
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
 * How many of each of one team's jobs a service type needs. Only new dates read it: rows already
 * on the rota never change. `expected` is what the form showed; rows are never deleted.
 */
async function setTypeJobs(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'setTypeJobs' }>
): Promise<ActionResult> {
	const t = cat.types.find((x) => x.key === a.type);
	if (!t) return gone('That service is not in the hub.');
	const changes: { job: string; was: number; is: number }[] = [];
	for (const [key, need] of Object.entries(a.counts ?? {})) {
		const j = cat.jobs.find((x) => x.key === key);
		if (!j || j.team !== a.team) return gone('That job is not in the list.');
		if (j.retired) return invalid(`${j.name} is no longer used.`);
		if (j.dayWide) return invalid(`${j.name} is one for the whole Sunday, not for one service.`);
		if (!Number.isInteger(need) || need < 0 || need > TYPE_JOB_MAX)
			return invalid(`${j.name} needs 0 to ${TYPE_JOB_MAX} people.`);
		const was = needOf(cat.typeJobs, t.key, key);
		if (a.expected?.[key] !== was) return stale(`${j.name} ${was}`);
		if (need !== was) changes.push({ job: key, was, is: need });
	}
	if (!changes.length) return ok();
	await c.db.batch(
		changes.flatMap(({ job, was, is }) => [
			c.db
				.prepare(
					`INSERT INTO type_jobs (type, job, need, sort, changed_at, changed_by)
					 VALUES (?1, ?2, ?3, (SELECT ifnull(max(sort), -1) + 1 FROM type_jobs WHERE type = ?1),
					   ?4, ?5)
					 ON CONFLICT (type, job) DO UPDATE SET need = ?3, changed_at = ?4, changed_by = ?5`
				)
				.bind(t.key, job, is, c.at, c.by),
			history(c, 'types', t.key, `job:${job}`, String(was), String(is))
		])
	);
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
	const hues = TEAM_HUES[team] ?? [];
	if (!hues.includes(j.hue as JobHue)) return 'Pick a colour from the list.';
	if (!(JOB_ICON_CHOICES as readonly string[]).includes(j.icon))
		return 'Pick an icon from the list.';
	const m = j.arriveMinutes;
	if (!Number.isInteger(m) || m < 0 || m > CATALOG_LIMITS.arrive)
		return `Arrive is 0 to ${CATALOG_LIMITS.arrive} minutes early.`;
	return null;
}

async function addJob(
	c: Ctx,
	cat: Catalog,
	a: Extract<Action, { action: 'addJob' }>
): Promise<ActionResult> {
	const hues = TEAM_HUES[a.team];
	if (!hues) return invalid('That team has no job list.');
	const words: JobWords = {
		name: clean(a.name),
		hue: a.hue || hues[0],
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
	const j = cat.jobs.find((x) => x.key === a.key);
	if (!j || j.team !== a.team) return gone('That job is not in the list.');
	if (a.version !== j.version) return stale(j.name);
	// The six rota jobs keep their colour, icon and whole-day rule: screens draw those from code.
	const fixed = onSundayRota(j.key);
	const words: JobWords = {
		name: clean(a.name),
		hue: fixed ? j.hue : a.hue || j.hue,
		icon: fixed ? j.icon : a.icon || j.icon,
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
	await c.db.batch(changes.map(([f, was, is]) => jobHistory(c, j.key, f, was, is)));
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
	const mine = cat.jobs.filter((x) => x.team === team);
	const inUse = mine.filter((x) => !x.retired);
	const i = inUse.findIndex((x) => x.key === key);
	const j = i + dir;
	if (i < 0) return gone('That job is not in the list.');
	if (j < 0 || j >= inUse.length) return ok();
	[inUse[i], inUse[j]] = [inUse[j], inUse[i]];
	const order = [...inUse, ...mine.filter((x) => x.retired)];
	await c.db.batch([
		...order.map((x, sort) =>
			c.db.prepare(`UPDATE jobs SET sort = ?1 WHERE key = ?2`).bind(sort, x.key)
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
	const j = cat.jobs.find((x) => x.key === key);
	if (!j || j.team !== team) return gone('That job is not in the list.');
	if (j.retired === retired) return ok();
	// Nothing on the rota is touched: a retired job's seats are hidden on every date after today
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
