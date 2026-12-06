// The team wiki's storage: pages, revisions and uploaded images in D1
// (migrations/0008_wiki.sql). App-owned: the rota sync never touches these tables.
// Reading needs the team role; every write must re-check the coordinator role in its action
// before calling in here (this module does not know who is asking, only their display name).
//
// Save draft and Publish (migration 0134): the LIVE columns (title, summary, area, jobs,
// symptoms, ask, body, updated_at, updated_by) are what readers, search and the Academy see.
// A saved change to a published guide goes to `draft` (JSON) beside them and touches none of
// them; Publish copies it over and writes the revision. A guide never published has
// `unpublished = 1`: its first words sit in the live columns but every reader query adds
// `unpublished = 0`, and saves before its first Publish update those columns directly.
// The editor's stale token is COALESCE(draft_at, updated_at), exposed as `updatedAt` by
// getPageById (the editing view); `getPageById(..., { live: true })` is the published view.
import { buildEntries } from '#lib/wiki/search.js';
import { imageSize, type ImageSize } from '#lib/editor/image-size.js';
import { stripLocation } from './strip-location.js';
import { versionStamp } from '#lib/when-words.js';
import {
	ASSET_MIMES,
	AREAS,
	JOBS,
	WIKI_LIMITS,
	type AssetMime,
	type SearchEntry,
	type WikiPage,
	type WikiPageSummary,
	type WikiRevision,
	type WikiRevisionMeta,
	type WikiRevisionSummary,
	type WikiTreeNode
} from '#lib/wiki/types.js';
import { guideLine } from './chat-lines.js';

// ---- Input ----

/** What the editor sends for the content of a page. */
export interface WikiPageInput {
	title: string;
	summary?: string;
	area?: string;
	jobs?: string[];
	symptoms?: string[];
	ask?: string;
	body?: string;
}

export interface WikiCreateInput extends WikiPageInput {
	/** Stable path like `sound/desk-basics`. Made from the parent's slug and the title if absent. */
	slug?: string;
	parentId?: string | null;
}

export type WikiPageFields = Required<WikiPageInput>;
export type WikiErrors = Partial<Record<keyof WikiCreateInput, string>>;

export type PageResult =
	| { ok: true; page: WikiPage }
	| { ok: false; reason: 'invalid'; errors: WikiErrors }
	| { ok: false; reason: 'stale' | 'not-found' };

export const SLUG_SHAPE = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/;

const L = WIKI_LIMITS;

/** Trim and check the content fields. Errors are in the words the editor shows. */
export function validatePageInput(
	input: WikiPageInput
): { ok: true; value: WikiPageFields } | { ok: false; errors: WikiErrors } {
	const errors: WikiErrors = {};
	const title = (input.title ?? '').replace(/\s+/g, ' ').trim();
	if (!title) errors.title = 'Please give the page a title.';
	else if (title.length > L.title) errors.title = `Keep the title under ${L.title} characters.`;
	const summary = (input.summary ?? '').replace(/\s+/g, ' ').trim();
	if (summary.length > L.summary)
		errors.summary = `Keep the summary under ${L.summary} characters.`;
	const ask = (input.ask ?? '').replace(/\s+/g, ' ').trim();
	if (ask.length > L.ask) errors.ask = `Keep this under ${L.ask} characters.`;
	const body = (input.body ?? '').replace(/\r\n?/g, '\n');
	if (body.length > L.body) errors.body = 'This page is too long. Split it into two pages.';
	const area = (input.area ?? '').trim();
	if (area && !AREAS.some((a) => a.id === area)) errors.area = 'Pick one of the areas in the list.';
	const jobs = [...new Set((input.jobs ?? []).map((j) => j.trim()))].filter((j) =>
		JOBS.some((x) => x.id === j)
	);
	const symptoms = (input.symptoms ?? []).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
	if (symptoms.length > L.symptoms) errors.symptoms = `Keep it to ${L.symptoms} phrases.`;
	else if (symptoms.some((s) => s.length > L.symptom))
		errors.symptoms = `Keep each phrase under ${L.symptom} characters.`;
	if (Object.keys(errors).length) return { ok: false, errors };
	return { ok: true, value: { title, summary, area, jobs, symptoms, ask, body } };
}

const who = (by: string) => by.trim() || 'Someone';

// ---- Rows ----

interface PageRow {
	id: string;
	slug: string;
	parent_id: string | null;
	position: number;
	title: string;
	summary: string;
	area: string;
	jobs: string;
	symptoms: string;
	ask: string;
	body?: string;
	archived_at: string | null;
	created_at: string;
	updated_at: string;
	updated_by: string;
	unpublished?: number;
	has_draft?: number;
	draft?: string | null;
	draft_at?: string | null;
	draft_by?: string | null;
}

const SUMMARY_COLS = `id, slug, parent_id, position, title, summary, area, jobs, symptoms, ask, archived_at, created_at, updated_at, updated_by, unpublished, (draft IS NOT NULL) AS has_draft`;
const EDIT_COLS = `${SUMMARY_COLS}, body, draft, draft_at, draft_by`;
/** Every reader query adds this: a never-published guide is not there for them. */
const PUBLISHED = `unpublished = 0`;

function list(json: string): string[] {
	try {
		const v = JSON.parse(json);
		return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
	} catch {
		return [];
	}
}

const toSummary = (r: PageRow): WikiPageSummary => ({
	id: r.id,
	slug: r.slug,
	parentId: r.parent_id,
	position: r.position,
	title: r.title,
	summary: r.summary,
	area: r.area,
	jobs: list(r.jobs),
	symptoms: list(r.symptoms),
	ask: r.ask,
	archivedAt: r.archived_at,
	createdAt: r.created_at,
	updatedAt: r.updated_at,
	updatedBy: r.updated_by,
	hasDraft: !!r.has_draft,
	neverPublished: r.unpublished === 1
});

/** The published view: live columns only. */
const toPage = (r: PageRow): WikiPage => ({
	...toSummary(r),
	body: r.body ?? '',
	liveUpdatedAt: r.updated_at
});

/** The draft's fields if the row holds a readable one. */
function readDraft(r: PageRow): WikiPageFields | null {
	if (!r.draft) return null;
	try {
		const d = JSON.parse(r.draft) as Partial<WikiPageFields>;
		const v = validatePageInput({
			title: typeof d.title === 'string' ? d.title : '',
			summary: d.summary,
			area: d.area,
			jobs: d.jobs,
			symptoms: d.symptoms,
			ask: d.ask,
			body: d.body
		});
		return v.ok ? v.value : null;
	} catch {
		return null;
	}
}

/** The editing view: the draft's words when there is one, with its stamp as `updatedAt`. */
function toEditPage(r: PageRow): WikiPage {
	const live = toPage(r);
	const d = readDraft(r);
	if (!d) return live;
	return {
		...live,
		...d,
		hasDraft: true,
		updatedAt: r.draft_at ?? r.updated_at,
		updatedBy: r.draft_by ?? r.updated_by
	};
}

const editToken = (r: PageRow) => r.draft_at ?? r.updated_at;

const META_SQL = `json_object('area', area, 'jobs', json(jobs), 'symptoms', json(symptoms), 'ask', ask, 'parentId', parent_id, 'position', position)`;

/** A revision of the page as it is now, written only if the page still has this timestamp. */
function revisionFromPage(db: D1Database, id: string, at: string, by: string, note: string) {
	return db
		.prepare(
			`INSERT INTO wiki_revisions (page_id, title, summary, body, meta, note, edited_by, edited_at)
			 SELECT id, title, summary, body, ${META_SQL}, ?1, updated_by, updated_at
			 FROM wiki_pages WHERE id = ?2 AND updated_at = ?3 AND updated_by = ?4`
		)
		.bind(note, id, at, by);
}

/** A timestamp later than `after`, so the stale check always sees a change. */
function nextStamp(now: Date, after?: string): string {
	let t = now.getTime();
	if (after) {
		const prev = Date.parse(after);
		if (Number.isFinite(prev) && t <= prev) t = prev + 1;
	}
	return new Date(t).toISOString();
}

// ---- Reading ----

/**
 * Published, unarchived pages by default (what readers may see); `{ archived: true }` lists only
 * the archived ones; `{ includeUnpublished: true }` adds the never-published guides, for the
 * guides tree and editor only. Always the live columns, no bodies.
 */
export async function listPages(
	db: D1Database,
	opts: { archived?: boolean; includeUnpublished?: boolean } = {}
): Promise<WikiPageSummary[]> {
	const where = opts.archived
		? 'archived_at IS NOT NULL'
		: `archived_at IS NULL${opts.includeUnpublished ? '' : ` AND ${PUBLISHED}`}`;
	const { results } = await db
		.prepare(`SELECT ${SUMMARY_COLS} FROM wiki_pages WHERE ${where} ORDER BY position, title`)
		.all<PageRow>();
	return results.map(toSummary);
}

/** Pages as a tree, by position then title. A page whose parent is not in the list is a root. */
export function buildTree(pages: WikiPageSummary[]): WikiTreeNode[] {
	const nodes = new Map<string, WikiTreeNode>(pages.map((p) => [p.id, { ...p, children: [] }]));
	const roots: WikiTreeNode[] = [];
	for (const n of nodes.values()) {
		const parent = n.parentId ? nodes.get(n.parentId) : undefined;
		(parent ? parent.children : roots).push(n);
	}
	const order = (a: WikiTreeNode, b: WikiTreeNode) =>
		a.position - b.position || a.title.localeCompare(b.title);
	const sort = (xs: WikiTreeNode[]) => {
		xs.sort(order);
		xs.forEach((x) => sort(x.children));
	};
	sort(roots);
	return roots;
}

/**
 * The readers' guide tree: every live, published guide, no bodies. Course lessons (area
 * `course`) are read from their course, in order, so they stay out of it; their own pages
 * still open at /wiki/<slug>. One definition for the guides layout and the guide page.
 */
export async function guideTree(db: D1Database): Promise<WikiTreeNode[]> {
	return buildTree((await listPages(db)).filter((p) => p.area !== 'course'));
}

export async function getPageBySlug(
	db: D1Database,
	slug: string,
	opts: { includeArchived?: boolean } = {}
): Promise<WikiPage | null> {
	const r = await db
		.prepare(`SELECT ${SUMMARY_COLS}, body FROM wiki_pages WHERE slug = ?`)
		.bind(slug)
		.first<PageRow>();
	if (!r || (r.archived_at && !opts.includeArchived)) return null;
	// Readers get the live copy only; a guide never published is not there.
	if (r.unpublished === 1) return null;
	return toPage(r);
}

/**
 * By id, archived, unpublished or not (the editor opens them all). The EDITING view by default:
 * a saved draft's words and stamp come back as the page's own. `{ live: true }` is the
 * published copy. Never use this for a reader.
 */
export async function getPageById(
	db: D1Database,
	id: string,
	opts: { live?: boolean } = {}
): Promise<WikiPage | null> {
	const r = await db
		.prepare(`SELECT ${EDIT_COLS} FROM wiki_pages WHERE id = ?`)
		.bind(id)
		.first<PageRow>();
	if (!r) return null;
	return opts.live ? toPage(r) : toEditPage(r);
}

/**
 * The search entries for every live page (the guides part of /search.json,
 * src/lib/server/search-sources.ts). Course lesson pages (area `course`) are left out unless
 * their slug is in `openLessons`: the lessons of live courses this reader may open
 * (courseVisibleTo), which the caller works out. Left out by default.
 */
export async function searchEntriesFor(
	db: D1Database,
	opts: { openLessons?: ReadonlySet<string> } = {}
): Promise<SearchEntry[]> {
	const { results } = await db
		.prepare(
			`SELECT ${SUMMARY_COLS}, body FROM wiki_pages WHERE archived_at IS NULL AND ${PUBLISHED}`
		)
		.all<PageRow>();
	const open = opts.openLessons ?? new Set<string>();
	return buildEntries(results.filter((r) => r.area !== 'course' || open.has(r.slug)).map(toPage));
}

// ---- Writing pages ----

async function slugTaken(db: D1Database, slug: string): Promise<boolean> {
	const r = await db.prepare(`SELECT 1 AS x FROM wiki_pages WHERE slug = ?`).bind(slug).first();
	return !!r;
}

export function slugSegment(title: string): string {
	return (
		title
			.normalize('NFD')
			.replace(/[̀-ͯ]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'page'
	);
}

/**
 * Make a guide. `draft: true` (what the editor passes) starts it never published: hidden from
 * readers, search and the Academy until the first publishPage. The default is live, for seeds
 * and scripts.
 */
export async function createPage(
	db: D1Database,
	input: WikiCreateInput,
	by: string,
	now = new Date(),
	opts: { draft?: boolean } = {}
): Promise<PageResult> {
	const v = validatePageInput(input);
	if (!v.ok) return { ok: false, reason: 'invalid', errors: v.errors };
	const errors: WikiErrors = {};

	const parentId = input.parentId ?? null;
	let parentSlug = '';
	if (parentId) {
		const parent = await getPageById(db, parentId);
		if (!parent) errors.parentId = 'That parent page is not there any more.';
		else parentSlug = parent.slug;
	}

	let slug = (input.slug ?? '').trim();
	if (slug) {
		if (slug.length > L.slug || !SLUG_SHAPE.test(slug))
			errors.slug = 'Use lowercase letters, numbers and dashes, like sound/desk-basics.';
		else if (await slugTaken(db, slug)) errors.slug = 'Another page already uses that address.';
	} else if (!errors.parentId) {
		const base = (parentSlug ? parentSlug + '/' : '') + slugSegment(v.value.title);
		slug = base.slice(0, L.slug);
		for (let n = 2; await slugTaken(db, slug); n++) slug = `${base.slice(0, L.slug - 6)}-${n}`;
	}
	if (Object.keys(errors).length) return { ok: false, reason: 'invalid', errors };

	const sib = await db
		.prepare(`SELECT COALESCE(MAX(position), -1) + 1 AS next FROM wiki_pages WHERE parent_id IS ?`)
		.bind(parentId)
		.first<{ next: number }>();
	const id = crypto.randomUUID();
	const at = now.toISOString();
	const name = who(by);
	const f = v.value;
	try {
		await db.batch([
			db
				.prepare(
					`INSERT INTO wiki_pages (id, slug, parent_id, position, title, summary, area, jobs, symptoms, ask, body, created_at, updated_at, updated_by, unpublished)
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
				)
				.bind(
					id,
					slug,
					parentId,
					sib?.next ?? 0,
					f.title,
					f.summary,
					f.area,
					JSON.stringify(f.jobs),
					JSON.stringify(f.symptoms),
					f.ask,
					f.body,
					at,
					at,
					name,
					opts.draft ? 1 : 0
				),
			revisionFromPage(db, id, at, name, 'Created')
		]);
	} catch {
		return {
			ok: false,
			reason: 'invalid',
			errors: { slug: 'Another page already uses that address.' }
		};
	}
	const page = await getPageById(db, id);
	return page ? { ok: true, page } : { ok: false, reason: 'not-found' };
}

interface WriteOpts {
	note?: string;
	now?: Date;
}

const CONTENT_JSON = (f: WikiPageFields) =>
	JSON.stringify({
		title: f.title,
		summary: f.summary,
		area: f.area,
		jobs: f.jobs,
		symptoms: f.symptoms,
		ask: f.ask,
		body: f.body
	});

/**
 * Replace the LIVE copy if the page's edit token still equals `base`, drop any pending draft
 * and add a revision. `publish` also lifts "never published" (a restore leaves it as it was).
 */
async function writeLive(
	db: D1Database,
	id: string,
	f: WikiPageFields,
	by: string,
	base: string,
	opts: WriteOpts & { publish?: boolean }
): Promise<PageResult> {
	const name = who(by);
	const at = nextStamp(opts.now ?? new Date(), base);
	const out = await db.batch([
		db
			.prepare(
				`UPDATE wiki_pages SET title = ?, summary = ?, area = ?, jobs = ?, symptoms = ?, ask = ?, body = ?, updated_at = ?, updated_by = ?,
				 draft = NULL, draft_at = NULL, draft_by = NULL${opts.publish ? ', unpublished = 0' : ''}
				 WHERE id = ? AND COALESCE(draft_at, updated_at) = ?`
			)
			.bind(
				f.title,
				f.summary,
				f.area,
				JSON.stringify(f.jobs),
				JSON.stringify(f.symptoms),
				f.ask,
				f.body,
				at,
				name,
				id,
				base
			),
		revisionFromPage(db, id, at, name, opts.note ?? '')
	]);
	if (!out[0]?.meta?.changes) return { ok: false, reason: 'stale' };
	const page = await getPageById(db, id);
	return page ? { ok: true, page } : { ok: false, reason: 'not-found' };
}

async function editRow(db: D1Database, id: string): Promise<PageRow | null> {
	return db.prepare(`SELECT ${EDIT_COLS} FROM wiki_pages WHERE id = ?`).bind(id).first<PageRow>();
}

/**
 * Save the editor's content as a DRAFT. `baseUpdatedAt` is the editing view's `updatedAt` when
 * the editor opened: if anyone saved or published since, nothing is written and the reason is
 * 'stale'. A published guide keeps its live copy untouched (the words wait in `draft`); a
 * guide never published has nothing live yet, so its own columns take the words. No revision
 * is written: versions are what was published. The slug, parent and position never change here.
 */
export async function saveDraft(
	db: D1Database,
	id: string,
	input: WikiPageInput,
	by: string,
	baseUpdatedAt: string,
	opts: { now?: Date } = {}
): Promise<PageResult> {
	const v = validatePageInput(input);
	if (!v.ok) return { ok: false, reason: 'invalid', errors: v.errors };
	const row = await editRow(db, id);
	if (!row) return { ok: false, reason: 'not-found' };
	if (editToken(row) !== baseUpdatedAt) return { ok: false, reason: 'stale' };
	const f = v.value;
	const name = who(by);
	const at = nextStamp(opts.now ?? new Date(), baseUpdatedAt);
	const stmt =
		row.unpublished === 1
			? db
					.prepare(
						`UPDATE wiki_pages SET title = ?, summary = ?, area = ?, jobs = ?, symptoms = ?, ask = ?, body = ?, updated_at = ?, updated_by = ?
						 WHERE id = ? AND COALESCE(draft_at, updated_at) = ?`
					)
					.bind(
						f.title,
						f.summary,
						f.area,
						JSON.stringify(f.jobs),
						JSON.stringify(f.symptoms),
						f.ask,
						f.body,
						at,
						name,
						id,
						baseUpdatedAt
					)
			: db
					.prepare(
						`UPDATE wiki_pages SET draft = ?, draft_at = ?, draft_by = ?
						 WHERE id = ? AND COALESCE(draft_at, updated_at) = ?`
					)
					.bind(CONTENT_JSON(f), at, name, id, baseUpdatedAt);
	const out = await db.batch([stmt]);
	if (!out[0]?.meta?.changes) return { ok: false, reason: 'stale' };
	const page = await getPageById(db, id);
	return page ? { ok: true, page } : { ok: false, reason: 'not-found' };
}

/**
 * Publish: the editor's content replaces the live copy, any pending draft goes, the guide is
 * published if it never was, and a revision of the new live state is written with the note
 * ("What did you change?"). Stale like saveDraft.
 */
export async function publishPage(
	db: D1Database,
	id: string,
	input: WikiPageInput,
	by: string,
	baseUpdatedAt: string,
	opts: WriteOpts = {}
): Promise<PageResult> {
	const v = validatePageInput(input);
	if (!v.ok) return { ok: false, reason: 'invalid', errors: v.errors };
	const current = await getPageById(db, id);
	if (!current) return { ok: false, reason: 'not-found' };
	if (current.updatedAt !== baseUpdatedAt) return { ok: false, reason: 'stale' };
	const r = await writeLive(db, id, v.value, by, baseUpdatedAt, { ...opts, publish: true });
	// Build C: a calm line in #academy (team guides only; course lessons and worship guides stay put).
	if (r.ok && r.page.area !== 'course' && r.page.area !== 'worship')
		await guideLine(db, {
			id: r.page.id,
			slug: r.page.slug,
			title: r.page.title,
			version: r.page.liveUpdatedAt ?? r.page.updatedAt
		});
	return r;
}

// ---- Tree moves, archive ----

interface TreeRow {
	id: string;
	parent_id: string | null;
	position: number;
	archived_at: string | null;
}

async function allTreeRows(db: D1Database): Promise<TreeRow[]> {
	const { results } = await db
		.prepare(`SELECT id, parent_id, position, archived_at FROM wiki_pages ORDER BY position, id`)
		.all<TreeRow>();
	return results;
}

function descendantsOf(rows: TreeRow[], id: string): string[] {
	const out: string[] = [];
	const queue = [id];
	while (queue.length) {
		const cur = queue.shift() as string;
		for (const r of rows) {
			if (r.parent_id === cur && !out.includes(r.id)) {
				out.push(r.id);
				queue.push(r.id);
			}
		}
	}
	return out;
}

export type MoveResult = { ok: true } | { ok: false; reason: 'not-found' | 'no-parent' | 'cycle' };

/**
 * Put a page under `parentId` (null = top level) at `position` among its new siblings and
 * renumber them 0..n. A page cannot go under itself or its own descendants. A move changes
 * where the page sits, not what it says, so it leaves updatedAt and the history alone and
 * the page keeps its slug.
 */
export async function movePage(
	db: D1Database,
	id: string,
	parentId: string | null,
	position: number,
	_by: string
): Promise<MoveResult> {
	const rows = await allTreeRows(db);
	const page = rows.find((r) => r.id === id);
	if (!page) return { ok: false, reason: 'not-found' };
	if (parentId !== null) {
		if (!rows.some((r) => r.id === parentId)) return { ok: false, reason: 'no-parent' };
		if (parentId === id || descendantsOf(rows, id).includes(parentId))
			return { ok: false, reason: 'cycle' };
	}
	const siblings = (pid: string | null) =>
		rows.filter((r) => r.parent_id === pid && r.id !== id).map((r) => r.id);

	const target = siblings(parentId);
	const at = Math.min(
		Math.max(Math.trunc(Number.isFinite(position) ? position : 0), 0),
		target.length
	);
	target.splice(at, 0, id);

	const stmts: D1PreparedStatement[] = [];
	const set = (pid: string, pos: number, parent: string | null, moved: boolean) =>
		stmts.push(
			moved
				? db
						.prepare(`UPDATE wiki_pages SET parent_id = ?, position = ? WHERE id = ?`)
						.bind(parent, pos, pid)
				: db.prepare(`UPDATE wiki_pages SET position = ? WHERE id = ?`).bind(pos, pid)
		);
	target.forEach((pid, i) => set(pid, i, parentId, pid === id));
	if (page.parent_id !== parentId) {
		siblings(page.parent_id).forEach((pid, i) => set(pid, i, page.parent_id, false));
	}
	await db.batch(stmts);
	return { ok: true };
}

/** Hide a page and everything under it from the wiki. Nothing is deleted; restore brings it back. */
export async function archivePage(
	db: D1Database,
	id: string,
	_by: string,
	now = new Date()
): Promise<boolean> {
	const rows = await allTreeRows(db);
	if (!rows.some((r) => r.id === id)) return false;
	const at = now.toISOString();
	const ids = [id, ...descendantsOf(rows, id)].filter(
		(x) => !rows.find((r) => r.id === x)?.archived_at
	);
	if (!ids.length) return true;
	await db.batch(
		ids.map((x) => db.prepare(`UPDATE wiki_pages SET archived_at = ? WHERE id = ?`).bind(at, x))
	);
	return true;
}

/**
 * Bring an archived page back, with the pages that were archived along with it. If its
 * parent is still archived it comes back at the top level.
 */
export async function restorePage(db: D1Database, id: string, _by: string): Promise<boolean> {
	const rows = await allTreeRows(db);
	const page = rows.find((r) => r.id === id);
	if (!page) return false;
	if (!page.archived_at) return true;
	const stamp = page.archived_at;
	const ids = [
		id,
		...descendantsOf(rows, id).filter((x) => rows.find((r) => r.id === x)?.archived_at === stamp)
	];
	const parent = rows.find((r) => r.id === page.parent_id);
	const stmts = ids.map((x) =>
		db.prepare(`UPDATE wiki_pages SET archived_at = NULL WHERE id = ?`).bind(x)
	);
	if (page.parent_id && (!parent || parent.archived_at)) {
		const tops = rows.filter((r) => r.parent_id === null && !r.archived_at).length;
		stmts.push(
			db.prepare(`UPDATE wiki_pages SET parent_id = NULL, position = ? WHERE id = ?`).bind(tops, id)
		);
	}
	await db.batch(stmts);
	return true;
}

// ---- Revisions ----

interface RevisionRow {
	id: number;
	page_id: string;
	title: string;
	summary: string;
	body: string;
	meta: string;
	note: string;
	edited_by: string;
	edited_at: string;
}

function parseMeta(json: string): WikiRevisionMeta {
	let m: Partial<WikiRevisionMeta> = {};
	try {
		m = JSON.parse(json);
	} catch {
		/* an unreadable meta restores as empty fields */
	}
	return {
		area: typeof m.area === 'string' ? m.area : '',
		jobs: Array.isArray(m.jobs) ? m.jobs.filter((x) => typeof x === 'string') : [],
		symptoms: Array.isArray(m.symptoms) ? m.symptoms.filter((x) => typeof x === 'string') : [],
		ask: typeof m.ask === 'string' ? m.ask : '',
		parentId: typeof m.parentId === 'string' ? m.parentId : null,
		position: typeof m.position === 'number' ? m.position : 0
	};
}

/** Newest first, no bodies. */
export async function listRevisions(
	db: D1Database,
	pageId: string,
	limit = 100
): Promise<WikiRevisionSummary[]> {
	const { results } = await db
		.prepare(
			`SELECT id, page_id, title, note, edited_by, edited_at FROM wiki_revisions
			 WHERE page_id = ? ORDER BY id DESC LIMIT ?`
		)
		.bind(pageId, Math.min(Math.max(limit, 1), 500))
		.all<Omit<RevisionRow, 'summary' | 'body' | 'meta'>>();
	return results.map((r) => ({
		id: r.id,
		pageId: r.page_id,
		title: r.title,
		note: r.note,
		editedBy: r.edited_by,
		editedAt: r.edited_at
	}));
}

export async function getRevision(
	db: D1Database,
	pageId: string,
	revId: number
): Promise<WikiRevision | null> {
	const r = await db
		.prepare(`SELECT * FROM wiki_revisions WHERE page_id = ? AND id = ?`)
		.bind(pageId, revId)
		.first<RevisionRow>();
	if (!r) return null;
	return {
		id: r.id,
		pageId: r.page_id,
		title: r.title,
		summary: r.summary,
		body: r.body,
		meta: parseMeta(r.meta),
		note: r.note,
		editedBy: r.edited_by,
		editedAt: r.edited_at
	};
}

/**
 * Copy an old revision's words onto the LIVE page (title, summary, body, area, jobs, symptoms,
 * ask; not where it sits in the tree) and add a new revision "Brought back ...". Like a
 * publish it goes live at once (revisions are published versions) and drops any pending
 * draft; a guide that was never published stays unpublished.
 */
export async function restoreRevision(
	db: D1Database,
	pageId: string,
	revId: number,
	by: string,
	now = new Date()
): Promise<PageResult> {
	const [rev, page] = await Promise.all([getRevision(db, pageId, revId), getPageById(db, pageId)]);
	if (!rev || !page) return { ok: false, reason: 'not-found' };
	const fields: WikiPageFields = {
		title: rev.title,
		summary: rev.summary,
		body: rev.body,
		area: rev.meta.area,
		jobs: rev.meta.jobs,
		symptoms: rev.meta.symptoms,
		ask: rev.meta.ask
	};
	return writeLive(db, pageId, fields, by, page.updatedAt, {
		note: `Brought back the version from ${versionStamp(rev.editedAt, now)}`,
		now
	});
}

// ---- Images ----

export interface AssetFile {
	name: string;
	mime: string;
	bytes: Uint8Array | ArrayBuffer;
}

export type AssetResult =
	| { ok: true; id: string; url: string; mime: AssetMime; size: number }
	| { ok: false; reason: 'empty' | 'type' | 'too-big' | 'mismatch' };

const toBytes = (b: Uint8Array | ArrayBuffer): Uint8Array =>
	b instanceof Uint8Array ? b : new Uint8Array(b);

const ascii = (b: Uint8Array, from: number, to: number) =>
	String.fromCharCode(...b.slice(from, to));

/** Does the content look like the type it claims? Stops a script uploaded as "image/png". */
function looksLike(mime: AssetMime, b: Uint8Array): boolean {
	switch (mime) {
		case 'image/png':
			return b[0] === 0x89 && ascii(b, 1, 4) === 'PNG';
		case 'image/jpeg':
			return b[0] === 0xff && b[1] === 0xd8;
		case 'image/gif':
			return ascii(b, 0, 3) === 'GIF';
		case 'image/webp':
			return ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP';
		case 'image/svg+xml':
			return /<svg[\s>]/i.test(new TextDecoder().decode(b.slice(0, 4096)));
	}
}

/** The id for some bytes: first 24 hex characters of their SHA-256. The seed script uses the same. */
export async function assetId(bytes: Uint8Array): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
	return [...new Uint8Array(digest)]
		.map((x) => x.toString(16).padStart(2, '0'))
		.join('')
		.slice(0, 24);
}

/**
 * Store an image (png, jpeg, webp, gif or svg, up to 700 KB). The same bytes are stored once.
 * Location is dropped first (strip-location.ts), whatever the browser did before sending it.
 */
export async function putAsset(
	db: D1Database,
	file: AssetFile,
	by: string,
	now = new Date()
): Promise<AssetResult> {
	let bytes = toBytes(file.bytes);
	const mime = file.mime.split(';')[0].trim().toLowerCase() as AssetMime;
	if (!bytes.length) return { ok: false, reason: 'empty' };
	if (!ASSET_MIMES.includes(mime)) return { ok: false, reason: 'type' };
	if (bytes.length > L.assetBytes) return { ok: false, reason: 'too-big' };
	if (!looksLike(mime, bytes)) return { ok: false, reason: 'mismatch' };
	bytes = stripLocation(mime, bytes).bytes;
	const id = await assetId(bytes);
	const dims = imageSize(mime, bytes);
	await db
		.prepare(
			`INSERT OR IGNORE INTO wiki_assets (id, name, mime, bytes, size, width, height, created_by, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			file.name.slice(0, 200),
			mime,
			bytes,
			bytes.length,
			dims?.width ?? null,
			dims?.height ?? null,
			who(by),
			now.toISOString()
		)
		.run();
	return { ok: true, id, url: `/wiki/asset/${id}`, mime, size: bytes.length };
}

export interface Asset {
	id: string;
	name: string;
	mime: AssetMime;
	size: number;
	bytes: Uint8Array;
}

export async function getAsset(db: D1Database, id: string): Promise<Asset | null> {
	if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
	const r = await db
		.prepare(`SELECT id, name, mime, bytes, size FROM wiki_assets WHERE id = ?`)
		.bind(id)
		.first<{ id: string; name: string | null; mime: string; bytes: unknown; size: number }>();
	if (!r) return null;
	// D1 hands a BLOB back as an ArrayBuffer, a typed array or (older runtimes) an array of numbers.
	const raw = r.bytes;
	const bytes = Array.isArray(raw)
		? Uint8Array.from(raw as number[])
		: raw instanceof ArrayBuffer
			? new Uint8Array(raw)
			: ArrayBuffer.isView(raw)
				? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)
				: new Uint8Array();
	return { id: r.id, name: r.name ?? '', mime: r.mime as AssetMime, size: r.size, bytes };
}

/** The stored picture ids a guide's Markdown points at (/wiki/asset/<id>), each once. */
export function assetIdsIn(body: string): string[] {
	return [...new Set([...body.matchAll(/\/wiki\/asset\/([A-Za-z0-9_-]{1,64})/g)].map((m) => m[1]))];
}

/** Width and height for the given pictures, keyed by their /wiki/asset/<id> address. */
export async function assetSizes(
	db: D1Database,
	ids: string[]
): Promise<Record<string, ImageSize>> {
	const out: Record<string, ImageSize> = {};
	const list = ids.filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id)).slice(0, 90);
	if (!list.length) return out;
	const rows = await db
		.prepare(
			`SELECT id, width, height FROM wiki_assets
			 WHERE id IN (${list.map(() => '?').join(', ')}) AND width > 0 AND height > 0`
		)
		.bind(...list)
		.all<{ id: string; width: number; height: number }>();
	for (const r of rows.results) out[`/wiki/asset/${r.id}`] = { width: r.width, height: r.height };
	return out;
}
