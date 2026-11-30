// The document library (D1 `library_items`, migration 0041). App-owned: nothing goes to the
// Sheet and nobody is emailed. Routes check `library.read` / `library.manage` first; EVERY
// read here also takes `priv` (may this person see coordinator-only and archived rows?) and
// has no default, so a caller cannot forget to say. Archive, never delete; every change is
// audited, and the audit never holds a document's text.
import {
	cleanBody,
	cleanLibraryInput,
	ftsQuery,
	LIBRARY_ID_RE,
	pageOf,
	searchTerms,
	snippetOf,
	sortLibrary,
	isPdf,
	libraryHref,
	matchesFilters,
	type LibraryFilters,
	type LibraryCard,
	type LibraryFile,
	type LibraryHit,
	type LibraryInput,
	type LibraryItem,
	type LibraryKind,
	type LibraryProblems,
	type LibraryStatus,
	type LibraryVisibility,
	type Piece
} from '#lib/library.js';
import type { GearJob } from '#lib/gear.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import { audit } from './db.js';

/** Coordinators (library.manage) see coordinator-only and archived documents. */
export const seesPrivate = (roles: readonly AnyRole[]) => can(roles, 'library.manage');

interface Row {
	id: string;
	title: string;
	kind: string;
	room: string;
	jobs: string;
	dated: string;
	source: string;
	summary: string;
	body?: string;
	body_from: string;
	link: string;
	model: string;
	status: string;
	superseded_by: string | null;
	visibility: string;
	gear: string;
	guides: string;
	file_key: string;
	file_name: string;
	file_type: string;
	file_size: number;
	pages: number;
	created_at: string;
	updated_at: string;
	updated_by: string;
	archived_at: string | null;
}

const COLS = [
	'id',
	'title',
	'kind',
	'room',
	'jobs',
	'dated',
	'source',
	'summary',
	'body_from',
	'link',
	'model',
	'status',
	'superseded_by',
	'visibility',
	'gear',
	'guides',
	'file_key',
	'file_name',
	'file_type',
	'file_size',
	'pages',
	'created_at',
	'updated_at',
	'updated_by',
	'archived_at'
];
/**
 * The card columns. For someone who may not see coordinator-only documents, a "superseded by"
 * pointer to one is never read at all: not even its id leaves the database.
 */
function cols(priv: boolean, alias = 'library_items'): string {
	return COLS.map((c) =>
		c === 'superseded_by' && !priv
			? `(SELECT s.id FROM library_items s WHERE s.id = ${alias}.superseded_by
			    AND s.visibility = 'team' AND s.archived_at IS NULL) AS superseded_by`
			: `${alias}.${c}`
	).join(', ');
}

function strings(s: string): string[] {
	try {
		const v = JSON.parse(s);
		return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
	} catch {
		return [];
	}
}

const toCard = (r: Row): LibraryCard => ({
	id: r.id,
	title: r.title,
	kind: r.kind as LibraryKind,
	room: r.room,
	jobs: strings(r.jobs) as GearJob[],
	dated: r.dated,
	source: r.source,
	summary: r.summary,
	link: r.link,
	model: r.model,
	status: r.status as LibraryStatus,
	supersededBy: r.superseded_by,
	visibility: r.visibility as LibraryVisibility,
	gear: strings(r.gear),
	guides: strings(r.guides),
	file: r.file_key
		? {
				key: r.file_key,
				name: r.file_name,
				type: r.file_type,
				size: r.file_size,
				pages: r.pages
			}
		: null,
	hasText: r.body_from !== '',
	createdAt: r.created_at,
	updatedAt: r.updated_at,
	updatedBy: r.updated_by,
	archivedAt: r.archived_at
});

/** The one filter every read uses. `a` is the table alias, if any. */
function visible(priv: boolean, a = ''): string {
	const p = a ? `${a}.` : '';
	return priv ? `${p}archived_at IS NULL` : `${p}archived_at IS NULL AND ${p}visibility = 'team'`;
}

export async function listLibrary(
	db: D1Database,
	opts: { priv: boolean; archived?: boolean }
): Promise<LibraryCard[]> {
	// The archive is for coordinators only.
	if (opts.archived && !opts.priv) return [];
	const where = opts.archived ? 'archived_at IS NOT NULL' : visible(opts.priv);
	const { results } = await db
		.prepare(`SELECT ${cols(opts.priv)} FROM library_items WHERE ${where}`)
		.all<Row>();
	return sortLibrary(results.map(toCard));
}

/** One document with its text; null when it is not there or not this person's to see. */
export async function getLibraryItem(
	db: D1Database,
	id: string,
	opts: { priv: boolean }
): Promise<LibraryItem | null> {
	if (!LIBRARY_ID_RE.test(id)) return null;
	const where = opts.priv ? '1' : visible(false);
	const r = await db
		.prepare(`SELECT ${cols(opts.priv)}, body FROM library_items WHERE id = ? AND ${where}`)
		.bind(id)
		.first<Row>();
	return r ? { ...toCard(r), body: r.body ?? '', bodyFrom: r.body_from as '' } : null;
}

/** Documents that name this gear item, or this guide. */
export async function libraryForGear(db: D1Database, gearId: string, opts: { priv: boolean }) {
	return (await listLibrary(db, opts)).filter((d) => d.gear.includes(gearId));
}

export async function libraryForGuide(db: D1Database, slug: string, opts: { priv: boolean }) {
	return (await listLibrary(db, opts)).filter((d) => d.guides.includes(slug));
}

/**
 * THE full-text search of the library (title, summary and the text inside, FTS5), current
 * documents first. The Library page calls only this, so a hub-wide index can take over its
 * inside without touching the page. Someone without library.read gets nothing, and
 * coordinator-only documents are read only for library.manage.
 */
export async function searchLibrary(
	db: D1Database,
	viewer: { roles: readonly AnyRole[] },
	query: string,
	filters: Partial<LibraryFilters> & { limit?: number } = {}
): Promise<LibraryHit[]> {
	if (!can(viewer.roles, 'library.read')) return [];
	const priv = seesPrivate(viewer.roles);
	const terms = searchTerms(query);
	const match = ftsQuery(terms);
	if (!match) return [];
	const { results } = await db
		.prepare(
			`SELECT ${cols(priv, 'i')}, i.body AS body FROM library_fts f
			 JOIN library_items i ON i.id = f.item_id
			 WHERE library_fts MATCH ? AND ${visible(priv, 'i')}
			 ORDER BY CASE i.status WHEN 'current' THEN 0 WHEN 'superseded' THEN 1 ELSE 2 END,
			 bm25(library_fts, 0, 10, 4, 1, 3)
			 LIMIT 200`
		)
		.bind(match)
		.all<Row>();
	return results
		.map((r) => ({ row: r, item: toCard(r) }))
		.filter(({ item }) => matchesFilters(item, filters))
		.slice(0, filters.limit ?? 40)
		.map(({ row, item }) => {
			const body = row.body ?? '';
			return {
				item,
				snippet: snippetOf(body, terms) ??
					snippetOf(item.summary, terms) ?? [{ text: item.summary.slice(0, 180), hit: false }],
				page: isPdf(row.file_type) && row.body_from === 'file' ? pageOf(body, terms) : null
			};
		});
}

/** One thing a hub-wide index can hold: a document, or one page of a PDF whose text is known. */
export interface LibrarySearchRow {
	/** The document id; a page row is `<id>:p<number>`. */
	id: string;
	kind: 'library';
	title: string;
	body: string;
	/** An app path; page rows open at their page. */
	link: string;
	room: string;
	jobs: GearJob[];
	status: LibraryStatus;
	/** yyyy, yyyy-mm, yyyy-mm-dd or ''. */
	date: string;
	/** Who may see it. The indexer MUST filter on this. */
	capability: 'library.read' | 'library.manage';
}

/**
 * Every live document for an indexer, coordinator-only ones included and marked with their
 * capability. A PDF read from its file gives one row for the document (summary and model)
 * and one per page with text; everything else gives one row with all its text.
 */
export async function librarySearchRows(db: D1Database): Promise<LibrarySearchRow[]> {
	const { results } = await db
		.prepare(`SELECT ${cols(true)}, body FROM library_items WHERE ${visible(true)}`)
		.all<Row>();
	return results.flatMap((r) => {
		const d = toCard(r);
		const base = {
			kind: 'library' as const,
			title: d.title,
			room: d.room,
			jobs: d.jobs,
			status: d.status,
			date: d.dated,
			capability:
				d.visibility === 'coordinators' ? ('library.manage' as const) : ('library.read' as const)
		};
		const paged = isPdf(r.file_type) && r.body_from === 'file' && (r.body ?? '').includes('\f');
		const pages = paged ? (r.body ?? '').split('\f') : [];
		const whole = paged ? '' : (r.body ?? '').replace(/\f/g, '\n');
		return [
			{
				...base,
				id: d.id,
				body: [d.summary, d.model, whole].filter(Boolean).join('\n'),
				link: libraryHref(d.id)
			},
			...pages.flatMap((text, i) =>
				text.trim()
					? [
							{
								...base,
								id: `${d.id}:p${i + 1}`,
								body: text.trim(),
								link: libraryHref(d.id, i + 1)
							}
						]
					: []
			)
		];
	});
}

/** What the hub search palette gets: the card and the start of its text. */
export async function libraryForSearch(db: D1Database, opts: { priv: boolean }) {
	const { results } = await db
		.prepare(
			`SELECT ${cols(opts.priv)}, substr(body, 1, 6000) AS body
			 FROM library_items WHERE ${visible(opts.priv)}`
		)
		.all<Row>();
	return sortLibrary(
		results.map((r) => ({ ...toCard(r), text: (r.body ?? '').replace(/\f/g, ' ') }))
	);
}

// ---- Writes ------------------------------------------------------------------------------

export interface LibraryExtra {
	/** The text; left alone on an update when not given. */
	body?: string;
	bodyFrom?: '' | 'file' | 'typed';
	/** A file already put in R2; left alone on an update when not given. */
	file?: LibraryFile;
	id?: string;
	importKey?: string;
	now?: Date;
}

export type LibraryWrite =
	| { ok: true; id: string }
	| { ok: false; problems: LibraryProblems }
	| { ok: false; missing: true };

const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
export function newLibraryId(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(12));
	return Array.from(bytes, (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join('');
}

/** The successor must be another document that is still there. */
async function successorProblem(
	db: D1Database,
	id: string,
	next: string | null
): Promise<LibraryProblems | null> {
	if (!next) return null;
	if (next === id) return { supersededBy: 'A document cannot replace itself.' };
	const row = await db
		.prepare(`SELECT id FROM library_items WHERE id = ? AND archived_at IS NULL`)
		.bind(next)
		.first();
	return row ? null : { supersededBy: 'That document is not in the library any more.' };
}

const textOf = (extra: LibraryExtra) => {
	const body = cleanBody(extra.body ?? '');
	return { body, from: body ? (extra.bodyFrom ?? 'typed') || 'typed' : '' };
};

export async function createLibraryItem(
	db: D1Database,
	by: string,
	input: LibraryInput,
	extra: LibraryExtra = {}
): Promise<LibraryWrite> {
	const r = cleanLibraryInput(input);
	if (!r.ok) return { ok: false, problems: r.problems };
	const v = r.value;
	const id = extra.id && LIBRARY_ID_RE.test(extra.id) ? extra.id : newLibraryId();
	const bad = await successorProblem(db, id, v.supersededBy);
	if (bad) return { ok: false, problems: bad };
	const at = (extra.now ?? new Date()).toISOString();
	const text = textOf(extra);
	const f = extra.file;
	await db
		.prepare(
			`INSERT INTO library_items (id, title, kind, room, jobs, dated, source, summary, body,
			 body_from, link, model, status, superseded_by, visibility, gear, guides, file_key,
			 file_name, file_type, file_size, pages, import_key, created_at, created_by,
			 updated_at, updated_by)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			v.title,
			v.kind,
			v.room,
			JSON.stringify(v.jobs),
			v.dated,
			v.source,
			v.summary,
			text.body,
			text.from,
			v.link,
			v.model,
			v.status,
			v.supersededBy,
			v.visibility,
			JSON.stringify(v.gear),
			JSON.stringify(v.guides),
			f?.key ?? '',
			f?.name ?? '',
			f?.type ?? '',
			f?.size ?? 0,
			f?.pages ?? 0,
			extra.importKey ?? null,
			at,
			by,
			at,
			by
		)
		.run();
	await audit(db, by, 'library.add', {
		id,
		title: v.title,
		visibility: v.visibility,
		file: f?.key ?? null
	});
	return { ok: true, id };
}

export async function updateLibraryItem(
	db: D1Database,
	by: string,
	id: string,
	input: LibraryInput,
	extra: LibraryExtra = {}
): Promise<LibraryWrite> {
	const r = cleanLibraryInput(input);
	if (!r.ok) return { ok: false, problems: r.problems };
	const v = r.value;
	const before = await getLibraryItem(db, id, { priv: true });
	if (!before || before.archivedAt) return { ok: false, missing: true };
	const bad = await successorProblem(db, id, v.supersededBy);
	if (bad) return { ok: false, problems: bad };
	const text =
		extra.body === undefined ? { body: before.body, from: before.bodyFrom } : textOf(extra);
	const f = extra.file ?? before.file;
	await db
		.prepare(
			`UPDATE library_items SET title = ?, kind = ?, room = ?, jobs = ?, dated = ?, source = ?,
			 summary = ?, body = ?, body_from = ?, link = ?, model = ?, status = ?, superseded_by = ?,
			 visibility = ?, gear = ?, guides = ?, file_key = ?, file_name = ?, file_type = ?,
			 file_size = ?, pages = ?, updated_at = ?, updated_by = ? WHERE id = ?`
		)
		.bind(
			v.title,
			v.kind,
			v.room,
			JSON.stringify(v.jobs),
			v.dated,
			v.source,
			v.summary,
			text.body,
			text.from,
			v.link,
			v.model,
			v.status,
			v.supersededBy,
			v.visibility,
			JSON.stringify(v.gear),
			JSON.stringify(v.guides),
			f?.key ?? '',
			f?.name ?? '',
			f?.type ?? '',
			f?.size ?? 0,
			f?.pages ?? 0,
			(extra.now ?? new Date()).toISOString(),
			by,
			id
		)
		.run();
	await audit(db, by, 'library.change', {
		id,
		title: v.title,
		status: v.status,
		visibility: v.visibility,
		text: extra.body !== undefined,
		// The earlier file stays in storage; its key is kept here so it can be found again.
		...(extra.file ? { file: extra.file.key, replaced: before.file?.key ?? null } : {})
	});
	return { ok: true, id };
}

/** Takes a document off the library (and brings it back). Its files stay. */
export async function setLibraryArchived(
	db: D1Database,
	by: string,
	id: string,
	archived: boolean,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.prepare(
			`UPDATE library_items SET archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ?
			 WHERE id = ? AND archived_at IS ${archived ? 'NULL' : 'NOT NULL'}`
		)
		.bind(archived ? now.toISOString() : null, archived ? by : null, now.toISOString(), by, id)
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, archived ? 'library.archive' : 'library.unarchive', { id });
	return true;
}
