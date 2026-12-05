// The index's one row shape and the only code that writes it (docs/SEARCH.md "Row shape").
// `replaceSource` swaps a source's rows for a new set, writing only what changed, in one
// batch; `indexUnit` / `removeUnit` do the same for one row (the seam for other features,
// such as the document library). Every string is scrubbed of emails and phone numbers here,
// whatever built it.
import type { Capability } from '#lib/capabilities.js';
import type { UnitKind, UnitStatus } from '#lib/search/kinds.js';
import { queryWords } from '#lib/search/text.js';

export interface SearchUnit {
	/** Unique and stable: `<source>:<thing>:<part>`. */
	uid: string;
	kind: UnitKind;
	/** The thing the unit is part of: at most two units of one ref show in a list. */
	ref: string;
	/** Order inside the thing, for "the next steps". */
	seq?: number;
	title: string;
	heading?: string;
	body?: string;
	/** Searched, never shown. */
	keywords?: string;
	/** The deep link to exactly this unit. */
	href: string;
	/** The capability needed to see it. */
	cap: Capability;
	/** Tokens the viewer must ALL hold as well (viewer.ts). */
	aud?: string[];
	/** Only this person (rota name) sees it. */
	owner?: string;
	room?: string;
	jobs?: string[];
	status?: UnitStatus;
	/** The day it is about or was written, yyyy-MM-dd. */
	date?: string;
	/** Not shown after this day. */
	until?: string;
	/** A page number, for PDF text. */
	page?: number | null;
	note?: string;
}

const BODY_MAX = 4000;

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu;
// 10 or 11 digits with the usual separators, or a 7 digit local number written 555-1234.
const PHONE =
	/(?<![\d-])(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]?\d{4}(?![\d-])|(?<![\d-])\d{3}-\d{4}(?![\d-])/g;

/** No contact details in the index, whatever a person typed into the thing being indexed. */
export const scrub = (s: string): string => s.replace(EMAIL, '').replace(PHONE, '');

interface Row {
	uid: string;
	source: string;
	kind: string;
	ref: string;
	seq: number;
	title: string;
	heading: string;
	body: string;
	keywords: string;
	href: string;
	cap: string;
	aud: string;
	owner: string;
	room: string;
	jobs: string;
	status: string;
	date: string;
	until: string;
	page: number | null;
	note: string;
	hash: string;
}

const COLUMNS = [
	'uid',
	'source',
	'kind',
	'ref',
	'seq',
	'title',
	'heading',
	'body',
	'keywords',
	'href',
	'cap',
	'aud',
	'owner',
	'room',
	'jobs',
	'status',
	'date',
	'until',
	'page',
	'note',
	'hash'
] as const;

/** FNV-1a, enough to notice a changed row. */
function hashOf(s: string): string {
	let h = 0x811c9dc5;
	for (let i = 0; i < s.length; i++) {
		h ^= s.charCodeAt(i);
		h = Math.imul(h, 0x01000193);
	}
	return `${(h >>> 0).toString(36)}-${s.length}`;
}

const squash = (s: string | undefined) =>
	scrub(s ?? '')
		.replace(/\s+/g, ' ')
		.trim();

export function toRow(source: string, u: SearchUnit): Row {
	const row: Omit<Row, 'hash'> = {
		uid: u.uid,
		source,
		kind: u.kind,
		ref: u.ref,
		seq: u.seq ?? 0,
		title: squash(u.title).slice(0, 200),
		heading: squash(u.heading).slice(0, 200),
		body: squash(u.body).slice(0, BODY_MAX),
		keywords: squash(u.keywords).slice(0, 500),
		href: u.href,
		cap: u.cap,
		aud: JSON.stringify([...(u.aud ?? [])].sort()),
		owner: u.owner ?? '',
		room: u.room ?? '',
		jobs: JSON.stringify(u.jobs ?? []),
		status: u.status ?? '',
		date: u.date ?? '',
		until: u.until ?? '',
		page: u.page ?? null,
		note: squash(u.note)
	};
	return { ...row, hash: hashOf(JSON.stringify(row)) };
}

const CHUNK_ROWS = 100;
const CHUNK_CHARS = 600_000;

/** JSON arrays small enough for one bound parameter each. */
export function chunks<T>(items: T[]): string[] {
	const out: string[] = [];
	let cur: string[] = [];
	let size = 0;
	for (const item of items) {
		const s = JSON.stringify(item);
		if (cur.length && (cur.length >= CHUNK_ROWS || size + s.length > CHUNK_CHARS)) {
			out.push(`[${cur.join(',')}]`);
			cur = [];
			size = 0;
		}
		cur.push(s);
		size += s.length;
	}
	if (cur.length) out.push(`[${cur.join(',')}]`);
	return out;
}

const INSERT = `INSERT OR REPLACE INTO search_units (${COLUMNS.join(', ')})
	SELECT ${COLUMNS.map((c) => `value ->> '${c}'`).join(', ')} FROM json_each(?1)`;
const DELETE = `DELETE FROM search_units WHERE uid IN (SELECT value FROM json_each(?1))`;

/** The distinct words of a source's rows, per visibility, for typo correction. */
function vocabOf(rows: Row[]) {
	const seen = new Map<string, { cap: string; aud: string; owner: string; word: string }>();
	for (const r of rows)
		for (const word of queryWords(`${r.title} ${r.heading} ${r.body} ${r.keywords}`)) {
			if (word.length < 3 || word.length > 24 || /^\d+$/.test(word)) continue;
			seen.set(`${r.cap}|${r.aud}|${r.owner}|${word}`, {
				cap: r.cap,
				aud: r.aud,
				owner: r.owner,
				word
			});
		}
	return [...seen.values()];
}

function vocabStatements(db: D1Database, source: string, rows: Row[]) {
	return [
		db.prepare(`DELETE FROM search_vocab WHERE source = ?1`).bind(source),
		...chunks(vocabOf(rows)).map((json) =>
			db
				.prepare(
					`INSERT OR IGNORE INTO search_vocab (source, cap, aud, owner, word)
					 SELECT ?1, value ->> 'cap', value ->> 'aud', value ->> 'owner', value ->> 'word'
					 FROM json_each(?2)`
				)
				.bind(source, json)
		)
	];
}

/**
 * The statements that make `source` hold exactly `units`: unchanged rows are left alone.
 * Returns [] when nothing differs.
 */
export async function replaceStatements(
	db: D1Database,
	source: string,
	units: SearchUnit[]
): Promise<D1PreparedStatement[]> {
	const rows = new Map(units.map((u) => [u.uid, toRow(source, u)]));
	const { results } = await db
		.prepare(`SELECT uid, hash FROM search_units WHERE source = ?1`)
		.bind(source)
		.all<{ uid: string; hash: string }>();
	const old = new Map(results.map((r) => [r.uid, r.hash]));
	const gone = [...old].filter(([uid, hash]) => rows.get(uid)?.hash !== hash).map(([uid]) => uid);
	const fresh = [...rows.values()].filter((r) => old.get(r.uid) !== r.hash);
	if (!gone.length && !fresh.length) return [];
	return [
		// Deleted, not replaced in place: the delete trigger keeps the full-text table right.
		...chunks(gone).map((json) => db.prepare(DELETE).bind(json)),
		...chunks(fresh).map((json) => db.prepare(INSERT).bind(json)),
		...vocabStatements(db, source, [...rows.values()])
	];
}

export async function replaceSource(db: D1Database, source: string, units: SearchUnit[]) {
	const stmts = await replaceStatements(db, source, units);
	if (stmts.length) await db.batch(stmts);
	return stmts.length > 0;
}

/**
 * Add or change one row. For features that keep their own rows in step (docs/REFERENCE.md "Search"):
 * call it, or push its statements into the same batch as the write with `unitStatements`.
 * Rows of a source registered in indexers.ts are replaced by that indexer, so use your own
 * source name.
 */
export function unitStatements(
	db: D1Database,
	source: string,
	unit: SearchUnit
): D1PreparedStatement[] {
	const row = toRow(source, unit);
	return [
		db.prepare(DELETE).bind(JSON.stringify([row.uid])),
		db.prepare(INSERT).bind(JSON.stringify([row])),
		...(vocabOf([row]).length
			? chunks(vocabOf([row])).map((json) =>
					db
						.prepare(
							`INSERT OR IGNORE INTO search_vocab (source, cap, aud, owner, word)
							 SELECT ?1, value ->> 'cap', value ->> 'aud', value ->> 'owner', value ->> 'word'
							 FROM json_each(?2)`
						)
						.bind(source, json)
				)
			: [])
	];
}

export async function indexUnit(db: D1Database, source: string, unit: SearchUnit): Promise<void> {
	await db.batch(unitStatements(db, source, unit));
}

export async function removeUnit(db: D1Database, uid: string): Promise<void> {
	await db.batch([db.prepare(DELETE).bind(JSON.stringify([uid]))]);
}
