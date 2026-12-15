// Reading the repeating special services (docs/REFERENCE.md "Repeating services", migration
// 0227). Reads only: every write is av-rota.ts's, through `callAction`. No person's own rows:
// `held` says only that someone is on a date, never who.
import { avSeats } from './av-seats-sql.js';
import type { RepeatSpec } from '#lib/repeat-rule.js';

export interface RepeatRow extends RepeatSpec {
	type: 'trad' | 'cont';
	placeId: string;
	placeOther: string;
	/** Job key to people. */
	counts: Record<string, number>;
	version: number;
}

export interface RepeatDate {
	/** The Schedule row. */
	id: string;
	date: string;
	note: string;
	/** Taken off the Schedule. */
	off: boolean;
	/** Someone is on it (a job, Standby or Learning). */
	held: boolean;
}

export interface RepeatView extends Omit<RepeatRow, 'made'> {
	/** Its rows from today, soonest first. */
	dates: RepeatDate[];
}

type Row = Record<string, unknown>;
const text = (v: unknown) => (v == null ? '' : String(v));

function counts(json: string): Record<string, number> {
	try {
		return JSON.parse(json) as Record<string, number>;
	} catch {
		return {};
	}
}

function repeatOf(r: Row, made: string[]): RepeatRow {
	return {
		id: text(r.id),
		name: text(r.name),
		type: r.type === 'cont' ? 'cont' : 'trad',
		times: text(r.times),
		placeId: text(r.place_id),
		placeOther: text(r.place_other),
		counts: counts(text(r.counts)),
		rule: text(r.rule),
		start: text(r.starts_on),
		until: text(r.until_on),
		version: Number(r.version),
		made
	};
}

/** Every repeat still running, with the dates it has made. */
export async function readRepeats(db: D1Database): Promise<RepeatRow[]> {
	const [repeats, made] = await Promise.all([
		db.prepare(`SELECT * FROM repeats WHERE stopped_at IS NULL ORDER BY name, id`).all<Row>(),
		db.prepare(`SELECT repeat_id, on_date FROM repeat_dates`).all<Row>()
	]);
	const by = new Map<string, string[]>();
	for (const r of made.results) {
		const id = text(r.repeat_id);
		by.set(id, [...(by.get(id) ?? []), text(r.on_date)]);
	}
	return repeats.results.map((r) => repeatOf(r, by.get(text(r.id)) ?? []));
}

/** Who-is-on-it for a list of rows (a JSON array of ids bound as ?1): any job, Standby, Learning. */
export const HELD_SQL = `SELECT service_id FROM assignments
	WHERE person NOT IN ('', '—') AND service_id IN (SELECT value FROM json_each(?1))
	  AND ${avSeats()}
	UNION SELECT service_id FROM creative_slots
	WHERE person NOT IN ('', '—') AND service_id IN (SELECT value FROM json_each(?1))
	UNION SELECT service_id FROM av_sundays
	WHERE (standby != '' OR learning != '') AND service_id IN (SELECT value FROM json_each(?1))`;

/** The running repeats and their rows from today, for Rota setup. */
export async function repeatViews(db: D1Database, today: string): Promise<RepeatView[]> {
	const repeats = await readRepeats(db);
	if (!repeats.length) return [];
	const { results } = await db
		.prepare(
			`SELECT r.repeat_id, d.service_id, d.date, d.note, d.archived_at
			 FROM repeat_dates r JOIN av_sundays d ON d.service_id = r.service_id
			 WHERE d.date >= ?1 ORDER BY d.date, d.service_id`
		)
		.bind(today)
		.all<Row>();
	const held = new Set(
		(
			await db
				.prepare(HELD_SQL)
				.bind(JSON.stringify(results.map((r) => text(r.service_id))))
				.all<Row>()
		).results.map((r) => text(r.service_id))
	);
	return repeats.map(({ made: _made, ...r }) => ({
		...r,
		dates: results
			.filter((d) => d.repeat_id === r.id)
			.map((d) => ({
				id: text(d.service_id),
				date: text(d.date),
				note: text(d.note),
				off: d.archived_at != null,
				held: held.has(text(d.service_id))
			}))
	}));
}
