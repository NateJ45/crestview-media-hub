// The AV rota in the hub, step A1 (docs/ROTA-MASTER-PLAN.md section 3a, docs/REFERENCE.md "AV rota
// in the hub"). Tables: migration 0192. The Sheet is still the master: while the Worker secret
// AV_IN_HUB is absent the 5-minute pull copies the snapshot into the tables (`importAv`, writing
// only what differs) and compares them (`compareAv`, counts only). Nothing reads the tables in any
// screen, no Sheet write changes, and the mirror is untouched. Once a pull has seen the switch on
// (`hub_since`), the import never runs again. Archive, never delete. Never a phone or Roster notes.
import { SERVICE_SLOT_KEYS, SLOT_COLUMNS, type Snapshot } from '#lib/rota-types.js';

export interface AvEnv {
	AV_IN_HUB?: string;
}

/** The switch: the Worker secret AV_IN_HUB is exactly "on". Absent until the cutover. */
export function avInHub(env: AvEnv | null | undefined): boolean {
	return env?.AV_IN_HUB === 'on';
}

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
			'learning'
		],
		rows: (snap) =>
			snap.services.map((s) => ({
				service_id: s.id,
				date: s.date,
				special: s.special ? '1' : '0',
				note: text(s.note),
				...Object.fromEntries(SERVICE_SLOT_KEYS.map((k) => [SLOT_COLUMNS[k], text(s.slots?.[k])])),
				standby: text(s.standby),
				learning: text(s.learning)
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
			'guardian'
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
				guardian: text(p.guardian)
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
	const results = await db.batch(
		AV_AREAS.map((area) => db.prepare(`SELECT * FROM ${AREAS[area].table}`))
	);
	return Object.fromEntries(
		AV_AREAS.map((area, i) => [
			area,
			new Map(
				(results[i].results as Record<string, unknown>[]).map((r) => [keyOf(AREAS[area], r), r])
			)
		])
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
export async function importAv(
	db: D1Database,
	snap: Snapshot,
	now = new Date()
): Promise<AvCounts> {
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
				const cols = [...a.keys, ...a.fields];
				const marks = cols.map((_, i) => `?${i + 1}`).join(', ');
				counts[area]++;
				groups.push([
					db
						.prepare(
							`INSERT INTO ${a.table} (${cols.join(', ')}, changed_at, changed_by)
							 VALUES (${marks}, ?${cols.length + 1}, 'import')`
						)
						.bind(...cols.map((c) => row[c]), at)
				]);
				continue;
			}
			const changed = a.fields.filter((f) => text(was[f]) !== row[f]);
			const back = !!was.archived_at;
			if (!changed.length && !back) continue;
			const n = a.keys.length;
			const sets = changed.map((f, i) => `${f} = ?${n + i + 2}`);
			counts[area]++;
			groups.push([
				db
					.prepare(
						`UPDATE ${a.table} SET ${[...sets, ''].join(', ')}archived_at = NULL,
						   version = version + 1, changed_at = ?${n + 1}, changed_by = 'import'
						 WHERE ${where}`
					)
					.bind(...a.keys.map((k) => row[k]), at, ...changed.map((f) => row[f])),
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

/**
 * How far the tables are from the snapshot, per area: one for each differing field, and one for
 * each row only one side has. Counts only, never a name. Never writes.
 */
export async function compareAv(db: D1Database, snap: Snapshot): Promise<AvCounts> {
	const have = await hubRows(db);
	const counts = noCounts();
	for (const area of AV_AREAS) {
		const a = AREAS[area];
		const sheet = sheetRows(a, snap);
		for (const [key, row] of sheet) {
			const hub = have[area].get(key);
			if (!hub || hub.archived_at) counts[area]++;
			else counts[area] += a.fields.filter((f) => text(hub[f]) !== row[f]).length;
		}
		for (const [key, hub] of have[area]) if (!hub.archived_at && !sheet.has(key)) counts[area]++;
	}
	return counts;
}

export interface AvOverlap {
	checkedAt: string;
	total: number;
	counts: AvCounts;
	cleanSince: string | null;
	hubSince: string | null;
}

/** Keep the pull's last comparison (one row of counts). */
export async function storeAvOverlap(db: D1Database, counts: AvCounts, now = new Date()) {
	const values = AV_AREAS.map((a) => counts[a]);
	const total = values.reduce((sum, n) => sum + n, 0);
	await db
		.prepare(
			`INSERT INTO av_overlap
			   (id, checked_at, total, sundays, people, training, setup, specials, clean_since)
			 VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6, ?7, CASE WHEN ?2 = 0 THEN ?1 END)
			 ON CONFLICT (id) DO UPDATE SET checked_at = ?1, total = ?2, sundays = ?3, people = ?4,
			   training = ?5, setup = ?6, specials = ?7,
			   clean_since = CASE WHEN ?2 = 0 THEN coalesce(av_overlap.clean_since, ?1) END`
		)
		.bind(now.toISOString(), total, ...values)
		.run();
}

export async function readAvOverlap(db: D1Database): Promise<AvOverlap | null> {
	const r = await db
		.prepare(`SELECT * FROM av_overlap WHERE id = 1`)
		.first<Record<string, unknown>>();
	if (!r) return null;
	return {
		checkedAt: text(r.checked_at),
		total: Number(r.total),
		counts: Object.fromEntries(AV_AREAS.map((a) => [a, Number(r[a])])) as AvCounts,
		cleanSince: (r.clean_since as string | null) ?? null,
		hubSince: (r.hub_since as string | null) ?? null
	};
}

/**
 * The AV rota's part of every pull. Never throws: a failure is logged and the pull goes on.
 * Off (and never on before): the import, then the comparison. On, or ever on: the comparison only.
 */
export async function avCheck(db: D1Database, snap: Snapshot, on: boolean, now = new Date()) {
	try {
		let since = (await readAvOverlap(db))?.hubSince ?? null;
		if (on && !since) {
			since = now.toISOString();
			await db
				.prepare(
					`INSERT INTO av_overlap (id, checked_at, hub_since) VALUES (1, ?1, ?1)
					 ON CONFLICT (id) DO UPDATE SET hub_since = ?1 WHERE av_overlap.hub_since IS NULL`
				)
				.bind(since)
				.run();
		}
		if (!since) await importAv(db, snap, now);
		await storeAvOverlap(db, await compareAv(db, snap), now);
	} catch (e) {
		console.error('[av] import or comparison failed', (e as Error).message);
	}
}
