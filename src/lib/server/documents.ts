// The generic "editable content" store (tables documents + document_revisions, migrations/0013).
// Any new editable thing (a public page, a checklist, an announcement, an email template) is a
// `kind` here instead of its own tables: draft, preview, publish, revisions with restore, and
// archive (never delete) come for free. docs/DESIGN.md "How to add a new editable thing".
//
// These helpers do not check who is asking: every route calls requireCan(locals, '<cap>', url)
// first and passes the person's rota name as `by`. Readers only ever get the published copy
// (getPublished); the working copy is for editors.
//
// The wiki keeps its own tables (wiki_pages, wiki_revisions) for now: moving 59 live guides,
// their revisions and picture links is not worth the risk until a feature needs it.

import { versionStamp } from '#lib/when-words.js';
import { checklistLine, newsLine } from './chat-lines.js';

export type DocStatus = 'draft' | 'published' | 'archived';
export type RevisionAction = 'create' | 'save' | 'publish' | 'restore' | 'archive' | 'unarchive';
export type Meta = Record<string, unknown>;

/** The note on a seed revision made from the code default, so History can return to it. */
export const BUILT_IN_NOTE = 'The built-in copy';

export const DOC_LIMITS = { title: 120, slug: 80, body: 200_000, meta: 100_000, note: 200 };

export interface Doc {
	id: string;
	kind: string;
	slug: string;
	status: DocStatus;
	/** The working copy: what editors see and save. */
	title: string;
	body: string;
	meta: Meta;
	/** The live copy readers see; null until first published. */
	published: { title: string; body: string; meta: Meta; at: string; by: string } | null;
	/** Published, and the working copy differs from the live copy. */
	hasChanges: boolean;
	createdAt: string;
	createdBy: string;
	updatedAt: string;
	updatedBy: string;
	archivedAt: string | null;
	archivedBy: string | null;
}

export interface Revision {
	id: number;
	documentId: string;
	action: RevisionAction;
	title: string;
	body: string;
	meta: Meta;
	note: string;
	editedBy: string;
	editedAt: string;
}

interface DocRow {
	id: string;
	kind: string;
	slug: string;
	status: DocStatus;
	title: string;
	body: string;
	meta: string;
	published_title: string | null;
	published_body: string | null;
	published_meta: string | null;
	published_at: string | null;
	published_by: string | null;
	created_at: string;
	created_by: string;
	updated_at: string;
	updated_by: string;
	archived_at: string | null;
	archived_by: string | null;
}

interface RevRow {
	id: number;
	document_id: string;
	action: RevisionAction;
	title: string;
	body: string;
	meta: string;
	note: string;
	edited_by: string;
	edited_at: string;
}

function parseMeta(s: string | null): Meta {
	if (!s) return {};
	try {
		const v = JSON.parse(s);
		return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
	} catch {
		return {};
	}
}

function toDoc(r: DocRow): Doc {
	const published =
		r.published_at !== null
			? {
					title: r.published_title ?? '',
					body: r.published_body ?? '',
					meta: parseMeta(r.published_meta),
					at: r.published_at,
					by: r.published_by ?? ''
				}
			: null;
	return {
		id: r.id,
		kind: r.kind,
		slug: r.slug,
		status: r.status,
		title: r.title,
		body: r.body,
		meta: parseMeta(r.meta),
		published,
		hasChanges:
			r.status === 'published' &&
			(r.title !== r.published_title || r.body !== r.published_body || r.meta !== r.published_meta),
		createdAt: r.created_at,
		createdBy: r.created_by,
		updatedAt: r.updated_at,
		updatedBy: r.updated_by,
		archivedAt: r.archived_at,
		archivedBy: r.archived_by
	};
}

const toRev = (r: RevRow): Revision => ({
	id: r.id,
	documentId: r.document_id,
	action: r.action,
	title: r.title,
	body: r.body,
	meta: parseMeta(r.meta),
	note: r.note,
	editedBy: r.edited_by,
	editedAt: r.edited_at
});

/** Lower-case words joined by hyphens, slash-separated sections allowed ("rooms/main"). */
export function isSlug(s: string): boolean {
	return (
		s.length > 0 &&
		s.length <= DOC_LIMITS.slug &&
		/^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(s)
	);
}

export type DocProblem =
	| 'bad-kind'
	| 'bad-slug'
	| 'slug-taken'
	| 'no-title'
	| 'too-long'
	| 'not-found'
	| 'archived'
	| 'conflict';

export type DocResult<T = Doc> = { ok: true; doc: T } | { ok: false; problem: DocProblem };

interface Content {
	title: string;
	body?: string;
	meta?: Meta;
}

function checkContent(c: Content): DocProblem | null {
	const title = c.title?.trim() ?? '';
	if (!title) return 'no-title';
	if (title.length > DOC_LIMITS.title) return 'too-long';
	if ((c.body ?? '').length > DOC_LIMITS.body) return 'too-long';
	if (JSON.stringify(c.meta ?? {}).length > DOC_LIMITS.meta) return 'too-long';
	return null;
}

async function addRevision(
	db: D1Database,
	doc: { id: string; title: string; body: string; meta: string },
	action: RevisionAction,
	note: string,
	by: string,
	at: string
) {
	await db
		.prepare(
			`INSERT INTO document_revisions (document_id, action, title, body, meta, note, edited_by, edited_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(doc.id, action, doc.title, doc.body, doc.meta, note.slice(0, DOC_LIMITS.note), by, at)
		.run();
}

async function row(db: D1Database, id: string): Promise<DocRow | null> {
	return db.prepare(`SELECT * FROM documents WHERE id = ?`).bind(id).first<DocRow>();
}

export async function getDocument(db: D1Database, id: string): Promise<Doc | null> {
	const r = await row(db, id);
	return r ? toDoc(r) : null;
}

/** The editor's view of one document by kind and slug (working copy included). */
export async function getBySlug(db: D1Database, kind: string, slug: string): Promise<Doc | null> {
	const r = await db
		.prepare(`SELECT * FROM documents WHERE kind = ? AND slug = ?`)
		.bind(kind, slug)
		.first<DocRow>();
	return r ? toDoc(r) : null;
}

/** What readers see: the live copy of a published document, or null (draft or archived). */
export async function getPublished(
	db: D1Database,
	kind: string,
	slug: string
): Promise<{ title: string; body: string; meta: Meta; at: string; by: string } | null> {
	const d = await getBySlug(db, kind, slug);
	return d && d.status === 'published' ? d.published : null;
}

/** One kind's documents for an editor's list, newest change first; archived only on request. */
export async function listDocuments(
	db: D1Database,
	kind: string,
	opts: { includeArchived?: boolean } = {}
): Promise<Doc[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM documents WHERE kind = ? ${opts.includeArchived ? '' : "AND status != 'archived'"}
			 ORDER BY updated_at DESC, id`
		)
		.bind(kind)
		.all<DocRow>();
	return results.map(toDoc);
}

export async function createDocument(
	db: D1Database,
	input: Content & { kind: string; slug: string },
	by: string,
	now = new Date(),
	/** Seed revisions say where the words came from ("The built-in copy"). */
	note = ''
): Promise<DocResult> {
	if (!/^[a-z][a-z0-9-]{0,39}$/.test(input.kind)) return { ok: false, problem: 'bad-kind' };
	if (!isSlug(input.slug)) return { ok: false, problem: 'bad-slug' };
	const bad = checkContent(input);
	if (bad) return { ok: false, problem: bad };
	if (await getBySlug(db, input.kind, input.slug)) return { ok: false, problem: 'slug-taken' };
	const at = now.toISOString();
	const doc = {
		id: crypto.randomUUID(),
		title: input.title.trim(),
		body: input.body ?? '',
		meta: JSON.stringify(input.meta ?? {})
	};
	await db
		.prepare(
			`INSERT INTO documents (id, kind, slug, status, title, body, meta, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(doc.id, input.kind, input.slug, doc.title, doc.body, doc.meta, at, by, at, by)
		.run();
	await addRevision(db, doc, 'create', note, by, at);
	return { ok: true, doc: (await getDocument(db, doc.id))! };
}

/**
 * Saves the working copy. Readers see no change until `publish`. `expectedUpdatedAt` is the
 * updatedAt the editor opened: if someone else saved since, nothing is written ('conflict').
 */
export async function saveDraft(
	db: D1Database,
	id: string,
	input: Content & { note?: string; expectedUpdatedAt?: string },
	by: string,
	now = new Date()
): Promise<DocResult> {
	const bad = checkContent(input);
	if (bad) return { ok: false, problem: bad };
	const cur = await row(db, id);
	if (!cur) return { ok: false, problem: 'not-found' };
	if (cur.status === 'archived') return { ok: false, problem: 'archived' };
	const at = now.toISOString();
	const next = {
		id,
		title: input.title.trim(),
		body: input.body ?? '',
		meta: JSON.stringify(input.meta ?? {})
	};
	// The conflict check and the write are one statement, so two saves cannot both win.
	const r = await db
		.prepare(
			`UPDATE documents SET title = ?, body = ?, meta = ?, updated_at = ?, updated_by = ?
			 WHERE id = ? AND status != 'archived' AND (? IS NULL OR updated_at = ?)`
		)
		.bind(
			next.title,
			next.body,
			next.meta,
			at,
			by,
			id,
			input.expectedUpdatedAt ?? null,
			input.expectedUpdatedAt ?? null
		)
		.run();
	if ((r.meta?.changes ?? 0) === 0) return { ok: false, problem: 'conflict' };
	await addRevision(db, next, 'save', input.note ?? '', by, at);
	return { ok: true, doc: (await getDocument(db, id))! };
}

/** Makes the working copy the live copy readers see. */
export async function publish(
	db: D1Database,
	id: string,
	by: string,
	note = '',
	now = new Date()
): Promise<DocResult> {
	const cur = await row(db, id);
	if (!cur) return { ok: false, problem: 'not-found' };
	if (cur.status === 'archived') return { ok: false, problem: 'archived' };
	const at = now.toISOString();
	await db
		.prepare(
			`UPDATE documents SET status = 'published', published_title = title, published_body = body,
			 published_meta = meta, published_at = ?, published_by = ? WHERE id = ?`
		)
		.bind(at, by, id)
		.run();
	await addRevision(db, cur, 'publish', note, by, at);
	const doc = (await getDocument(db, id))!;
	await publishedLine(db, doc, note, now);
	return { ok: true, doc };
}

/**
 * Build E: a checklist or a Team news item going live may post one calm Hub line (chat-lines.ts:
 * once per version, off unless chat and Hub rooms are on). Never throws, never names anyone.
 */
async function publishedLine(db: D1Database, doc: Doc, note: string, now: Date): Promise<void> {
	try {
		const at = doc.published?.at ?? now.toISOString();
		if (doc.kind === 'checklist' && note !== 'Brought in from the Sheet')
			await checklistLine(db, { id: doc.id, slug: doc.slug, version: at }, now);
		else if (doc.kind === 'announcement')
			await newsLine(
				db,
				{
					id: doc.id,
					title: doc.published?.title ?? doc.title,
					audience: String(doc.published?.meta.audience ?? 'all'),
					version: at
				},
				now
			);
	} catch {
		/* a Hub line is never worth a failed publish */
	}
}

/**
 * Makes the given content the live copy readers see, leaving the working copy alone (a
 * scheduled publish: the content is what was saved when the time was picked). Adds a
 * 'publish' revision holding exactly what went live.
 */
export async function publishContent(
	db: D1Database,
	id: string,
	content: Content,
	by: string,
	note = '',
	now = new Date()
): Promise<DocResult> {
	const bad = checkContent(content);
	if (bad) return { ok: false, problem: bad };
	const cur = await row(db, id);
	if (!cur) return { ok: false, problem: 'not-found' };
	if (cur.status === 'archived') return { ok: false, problem: 'archived' };
	const at = now.toISOString();
	const live = {
		id,
		title: content.title.trim(),
		body: content.body ?? '',
		meta: JSON.stringify(content.meta ?? {})
	};
	await db
		.prepare(
			`UPDATE documents SET status = 'published', published_title = ?, published_body = ?,
			 published_meta = ?, published_at = ?, published_by = ? WHERE id = ? AND status != 'archived'`
		)
		.bind(live.title, live.body, live.meta, at, by, id)
		.run();
	await addRevision(db, live, 'publish', note, by, at);
	const doc = (await getDocument(db, id))!;
	await publishedLine(db, doc, note, now);
	return { ok: true, doc };
}

/** Hides a document from readers and lists. Kept with every revision; `unarchive` brings it back. */
export async function archive(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<DocResult> {
	const cur = await row(db, id);
	if (!cur) return { ok: false, problem: 'not-found' };
	if (cur.status === 'archived') return { ok: false, problem: 'archived' };
	const at = now.toISOString();
	await db
		.prepare(
			`UPDATE documents SET status = 'archived', archived_at = ?, archived_by = ? WHERE id = ?`
		)
		.bind(at, by, id)
		.run();
	await addRevision(db, cur, 'archive', '', by, at);
	return { ok: true, doc: (await getDocument(db, id))! };
}

/** Back from the archive: published again if it had a live copy, otherwise a draft. */
export async function unarchive(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<DocResult> {
	const cur = await row(db, id);
	if (!cur) return { ok: false, problem: 'not-found' };
	if (cur.status !== 'archived') return { ok: true, doc: toDoc(cur) };
	const at = now.toISOString();
	await db
		.prepare(
			`UPDATE documents SET status = CASE WHEN published_at IS NULL THEN 'draft' ELSE 'published' END,
			 archived_at = NULL, archived_by = NULL WHERE id = ?`
		)
		.bind(id)
		.run();
	await addRevision(db, cur, 'unarchive', '', by, at);
	return { ok: true, doc: (await getDocument(db, id))! };
}

/** Every revision of one document, newest first. */
export async function listRevisions(db: D1Database, id: string): Promise<Revision[]> {
	const { results } = await db
		.prepare(`SELECT * FROM document_revisions WHERE document_id = ? ORDER BY id DESC`)
		.bind(id)
		.all<RevRow>();
	return results.map(toRev);
}

export async function getRevision(
	db: D1Database,
	id: string,
	revisionId: number
): Promise<Revision | null> {
	const r = await db
		.prepare(`SELECT * FROM document_revisions WHERE document_id = ? AND id = ?`)
		.bind(id, revisionId)
		.first<RevRow>();
	return r ? toRev(r) : null;
}

/**
 * Copies an old revision into the working copy (a new 'restore' revision; nothing is lost).
 * Like any save, readers see it only after `publish`.
 */
export async function restore(
	db: D1Database,
	id: string,
	revisionId: number,
	by: string,
	now = new Date()
): Promise<DocResult> {
	const rev = await getRevision(db, id, revisionId);
	if (!rev) return { ok: false, problem: 'not-found' };
	const cur = await row(db, id);
	if (!cur) return { ok: false, problem: 'not-found' };
	if (cur.status === 'archived') return { ok: false, problem: 'archived' };
	const at = now.toISOString();
	const meta = JSON.stringify(rev.meta);
	await db
		.prepare(
			`UPDATE documents SET title = ?, body = ?, meta = ?, updated_at = ?, updated_by = ? WHERE id = ?`
		)
		.bind(rev.title, rev.body, meta, at, by, id)
		.run();
	await addRevision(
		db,
		{ id, title: rev.title, body: rev.body, meta },
		'restore',
		`Brought back the version from ${versionStamp(rev.editedAt, now)}`,
		by,
		at
	);
	return { ok: true, doc: (await getDocument(db, id))! };
}

/** Plain words for each problem, for form `fail` messages. */
export const DOC_PROBLEM_WORDS: Record<DocProblem, string> = {
	'bad-kind': 'That kind of content is not known.',
	'bad-slug': 'The web address can use small letters, numbers and hyphens only.',
	'slug-taken': 'Something already uses that web address. Choose another.',
	'no-title': 'Give it a title.',
	'too-long': 'That is too long to save. Make it shorter.',
	'not-found': 'That is not there any more. Reload the page.',
	archived: 'That is in the archive. Bring it back first.',
	conflict:
		'Someone else saved this while you were writing. Your text is safe below. Copy what you need, then reload.'
};
