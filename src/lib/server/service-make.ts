// What "Add a service", "Copy to another date" and "Change this service" open with (docs/REFERENCE.md
// "Making services"): templates, services to copy from, the asked date's services and what is on the
// coming dates. Read when the panel opens, never with the page, and only by leaders (the route asks).
// Reads no name: a service's numbers are counted from its seats, and who is on them is dropped here.
import { can, type AnyRole } from '#lib/capabilities.js';
import { catalog, serviceKeyOf, serviceName, valueOn } from '#lib/catalog.js';
import { openSeatsOf } from '#lib/date-changes.js';
import { clockValue, splitNote } from '#lib/service-change.js';
import type { ChangeSource, MakeData, MakeSource } from '#lib/service-make.js';
import { SPECIAL_SERVICE } from '#lib/service-order.js';
import { servicesOn } from '#lib/slots.js';
import { serviceTime, shortDate } from '#lib/team.js';
import type { Setup } from '#lib/rota-types.js';
import { avSeats } from './av-seats-sql.js';
import { timesOf } from './av-rota.js';
import { addDays, getMeta } from './db.js';
import { specialPart } from './service-change.js';

const PAST_DAYS = 400;
const PAST_MAX = 24;

interface Row {
	id: string;
	date: string;
	special: boolean;
	note: string;
	place_id: string;
	place_other: string;
	slots: Record<string, string>;
}

/** Schedule rows with their seats; `where` is on `d`. */
async function rowsOf(db: D1Database, where: string, ...binds: string[]): Promise<Row[]> {
	const { results } = await db
		.prepare(
			`SELECT d.service_id AS id, d.date, d.special, d.note, d.place_id, d.place_other,
			   a.slot, a.person
			 FROM av_sundays d LEFT JOIN assignments a ON a.service_id = d.service_id
			   AND ${avSeats('a.slot')}
			 WHERE d.archived_at IS NULL AND ${where} ORDER BY d.date DESC, d.service_id`
		)
		.bind(...binds)
		.all<
			Omit<Row, 'slots' | 'special'> & {
				special: number | string;
				slot: string | null;
				person: string;
			}
		>();
	const out = new Map<string, Row>();
	for (const { slot, person, special, ...r } of results) {
		let row = out.get(r.id);
		if (!row) out.set(r.id, (row = { ...r, special: String(special) === '1', slots: {} }));
		if (slot) row.slots[slot] = person;
	}
	return [...out.values()];
}

/** The numbers of one part of a row: open and filled places alike. */
function countsOf(row: Row, part: string): Record<string, number> {
	return Object.fromEntries(
		catalog()
			.jobs.filter((j) => !j.retired && !j.dayWide && (j.team === 'av' || j.team === 'creative'))
			.map((j) => [j.key, openSeatsOf(row, part, j.key).length])
	);
}

/** Every service of one row. */
export function sourcesOf(
	row: Row,
	setup: Setup | null,
	repeating: ReadonlySet<string>
): ChangeSource[] {
	const cat = catalog();
	if (row.special) {
		const { name, time } = splitNote(row.note || 'Special service');
		const part = specialPart(row.slots);
		return [
			{
				key: `${row.id}|${SPECIAL_SERVICE}`,
				date: row.date,
				label: `${row.note || 'Special service'}, ${shortDate(row.date)}`,
				name,
				type: part === 'cont' ? 'cont' : 'trad',
				times: time ? [clockValue(time)] : [],
				place: row.place_id,
				placeOther: row.place_other,
				counts: countsOf(row, part || 'trad'),
				items: 0,
				serviceType: '',
				rowId: row.id,
				goesOn: repeating.has(row.id),
				counted: !!part
			}
		];
	}
	return servicesOn(row.slots, row.date).map((id) => {
		const key = serviceKeyOf(id);
		const time = serviceTime(setup, id, row.date, false);
		return {
			key: `${row.id}|${id}`,
			date: row.date,
			label: `${serviceName(id, row.date)}, ${shortDate(row.date)}`,
			name: serviceName(id, row.date),
			type: key === 'cont' ? 'cont' : 'trad',
			times: time ? [morning(time)] : [],
			place:
				valueOn(cat, key, 'place', row.date) ?? cat.types.find((t) => t.key === key)?.placeId ?? '',
			placeOther: '',
			counts: countsOf(row, key),
			items: 0,
			serviceType: key,
			rowId: '',
			goesOn: true,
			counted: true
		};
	});
}

/** A Sunday's stored time ("9:00", "1:30") as a time field's value: 7:00 to 11:59 is the morning. */
function morning(time: string): string {
	const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
	if (!m) return clockValue(time);
	const h = Number(m[1]);
	return `${String(h >= 7 ? h : h + 12).padStart(2, '0')}:${m[2]}`;
}

export interface TemplateRow {
	id: string;
	name: string;
	type: 'trad' | 'cont';
	times: string;
	place_id: string;
	place_other: string;
	counts: string;
	items: string;
}

export async function readTemplates(db: D1Database): Promise<TemplateRow[]> {
	const { results } = await db
		.prepare(
			`SELECT id, name, type, times, place_id, place_other, counts, items FROM service_templates
			 WHERE retired_at IS NULL ORDER BY name COLLATE NOCASE`
		)
		.all<TemplateRow>();
	return results;
}

export const mayOrder = (roles: readonly AnyRole[]) => can(roles, 'worship.manage');
export const numberTeams = (roles: readonly AnyRole[]) =>
	(['av', 'creative'] as const).filter((t) => can(roles, 'jobs.manage', t));

export async function makeData(
	db: D1Database,
	roles: readonly AnyRole[],
	today: string,
	date = ''
): Promise<MakeData> {
	const canOrder = mayOrder(roles);
	const [meta, templates, day, past, coming, running] = await Promise.all([
		getMeta(db),
		readTemplates(db),
		date ? rowsOf(db, `d.date = ?1`, date) : [],
		rowsOf(
			db,
			`d.date < ?1 AND (d.date >= ?2 OR (d.special = 1 AND d.date >= ?3))`,
			today,
			addDays(today, -14),
			addDays(today, -PAST_DAYS)
		),
		db
			.prepare(
				`SELECT date, note FROM av_sundays WHERE special = 1 AND archived_at IS NULL AND date >= ?1
				 ORDER BY date, service_id`
			)
			.bind(today)
			.all<{ date: string; note: string }>(),
		db
			.prepare(
				`SELECT d.service_id AS id FROM repeat_dates d JOIN repeats r ON r.id = d.repeat_id
				 WHERE r.stopped_at IS NULL AND d.on_date >= ?1`
			)
			.bind(today)
			.all<{ id: string }>()
	]);
	const setup = meta?.setup ?? null;
	const repeating = new Set(running.results.map((r) => r.id));
	const onDate = day.flatMap((r) => sourcesOf(r, setup, repeating));
	// A service that comes round again is offered once, as it was last time.
	const seen = new Set<string>();
	const pastList = past
		.flatMap((r) => sourcesOf(r, setup, repeating))
		.filter((s) => !seen.has(s.name.toLowerCase()) && seen.add(s.name.toLowerCase()))
		.slice(0, PAST_MAX);
	if (canOrder) await countItems(db, [...onDate, ...pastList]);
	return {
		templates: templates.map((t): MakeSource => ({
			key: t.id,
			date: '',
			label: t.name,
			name: t.name,
			type: t.type,
			times: timesOf(t.times).map(clockValue),
			place: t.place_id,
			placeOther: t.place_other,
			counts: JSON.parse(t.counts) as Record<string, number>,
			items: canOrder ? (JSON.parse(t.items) as unknown[]).length : 0
		})),
		past: pastList.map(({ serviceType: _t, rowId: _r, goesOn: _g, counted: _c, ...s }) => s),
		onDate,
		there: coming.results,
		teams: numberTeams(roles),
		canOrder,
		today
	};
}

/** How many items each service's order has. */
async function countItems(db: D1Database, list: MakeSource[]): Promise<void> {
	if (!list.length) return;
	const { results } = await db
		.prepare(
			`SELECT service_id || '|' || service AS key,
			   (SELECT count(*) FROM json_each(o.items) i
			    WHERE ifnull(json_extract(i.value, '$.archived'), 0) = 0) AS n
			 FROM service_orders o WHERE archived_at IS NULL
			   AND service_id || '|' || service IN (SELECT value FROM json_each(?1))`
		)
		.bind(JSON.stringify(list.map((s) => s.key)))
		.all<{ key: string; n: number }>();
	const by = new Map(results.map((r) => [r.key, r.n]));
	for (const s of list) s.items = by.get(s.key) ?? 0;
}

/** One service by its key (`<row id>|<service>`), as it is now. */
export async function sourceByKey(db: D1Database, key: string): Promise<ChangeSource | null> {
	const at = key.indexOf('|');
	if (at < 1) return null;
	const [rows, meta] = await Promise.all([
		rowsOf(db, `d.service_id = ?1`, key.slice(0, at)),
		getMeta(db)
	]);
	return (
		rows.flatMap((r) => sourcesOf(r, meta?.setup ?? null, new Set())).find((s) => s.key === key) ??
		null
	);
}
