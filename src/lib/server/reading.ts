// Reading progress (table reading_progress, migrations/0123; docs/REFERENCE.md "Reading progress"): how
// far each person has read each guide or course lesson and where they were. Only ever the
// reader's own rows: `person` is personKey(locals), never a field from the browser. The
// percent only goes up and `read_at` is set once; nothing is deleted or sent to the Sheet.
import type { AnyRole } from '#lib/capabilities.js';
import { can } from '#lib/capabilities.js';
import { lessonSlug } from '#lib/courses.js';
import { clampBlock, clampPercent, READ_AT_PERCENT, type Reading } from '#lib/reading.js';
import { liveCourseFor } from './courses.js';

interface Row {
	page_id: string;
	percent: number;
	at_block: number;
	updated_at: string;
	read_at: string | null;
}

const toReading = (r: Row): Reading => ({
	pageId: r.page_id,
	percent: r.percent,
	atBlock: r.at_block,
	updatedAt: r.updated_at,
	readAt: r.read_at
});

/**
 * May this reader track this page? A live guide needs `guides.read`; a course lesson (area
 * `course`) needs the course it belongs to, open to them (courseVisibleTo), and the page must
 * be one of that course's lessons. Archived pages are never tracked.
 */
export async function mayTrack(
	db: D1Database,
	roles: readonly AnyRole[],
	pageId: string,
	course: string | null
): Promise<boolean> {
	const page = await db
		.prepare(
			`SELECT slug, area FROM wiki_pages WHERE id = ? AND archived_at IS NULL AND unpublished = 0`
		)
		.bind(pageId)
		.first<{ slug: string; area: string }>();
	if (!page) return false;
	if (course) {
		const c = await liveCourseFor(db, roles, course);
		return !!c?.meta.lessons.some(
			(l) => l.guide === page.slug || lessonSlug(c.slug, l.id) === page.slug
		);
	}
	return page.area !== 'course' && can(roles, 'guides.read');
}

export type SaveResult = { ok: true; reading: Reading } | { ok: false; status: number };

/**
 * What the reading tracker posts: `{ page, percent, block, course? }`. Stores the furthest
 * point (never lower) and the last place; sets `read_at` the first time it reaches the end.
 */
export async function saveReading(
	db: D1Database,
	person: string,
	roles: readonly AnyRole[],
	body: unknown,
	now = new Date()
): Promise<SaveResult> {
	const b = (body ?? {}) as Record<string, unknown>;
	const pageId = typeof b.page === 'string' ? b.page : '';
	const course = typeof b.course === 'string' && b.course ? b.course : null;
	const percent = clampPercent(b.percent);
	const block = clampBlock(b.block);
	if (!person || !/^[A-Za-z0-9_-]{1,64}$/.test(pageId) || percent === null || block === null)
		return { ok: false, status: 400 };
	if (course !== null && !/^[a-z0-9-]{1,80}$/.test(course)) return { ok: false, status: 400 };
	if (!(await mayTrack(db, roles, pageId, course))) return { ok: false, status: 404 };
	const at = now.toISOString();
	const readAt = percent >= READ_AT_PERCENT ? at : null;
	await db
		.prepare(
			`INSERT INTO reading_progress (person, page_id, percent, at_block, updated_at, read_at)
			 VALUES (?, ?, ?, ?, ?, ?)
			 ON CONFLICT (person, page_id) DO UPDATE SET
			   percent = MAX(percent, excluded.percent),
			   at_block = excluded.at_block,
			   updated_at = excluded.updated_at,
			   read_at = COALESCE(read_at, excluded.read_at)`
		)
		.bind(person, pageId, percent, block, at, readAt)
		.run();
	const row = await db
		.prepare(
			`SELECT page_id, percent, at_block, updated_at, read_at FROM reading_progress
			 WHERE person = ? AND page_id = ?`
		)
		.bind(person, pageId)
		.first<Row>();
	return { ok: true, reading: toReading(row!) };
}

/** This person's reading of one page, or null. */
export async function readingOf(
	db: D1Database,
	person: string,
	pageId: string
): Promise<Reading | null> {
	const r = await db
		.prepare(
			`SELECT page_id, percent, at_block, updated_at, read_at FROM reading_progress
			 WHERE person = ? AND page_id = ?`
		)
		.bind(person, pageId)
		.first<Row>();
	return r ? toReading(r) : null;
}

/**
 * Guides (never course lessons, which pay through their tick) this person has read to the end,
 * oldest first: the XP and badge facts. Archived guides still count, so XP never goes down.
 */
export async function guidesRead(
	db: D1Database,
	person: string
): Promise<{ pageId: string; at: string }[]> {
	if (!person) return [];
	const rows = await db
		.prepare(
			`SELECT r.page_id, r.read_at FROM reading_progress r
			 JOIN wiki_pages p ON p.id = r.page_id
			 WHERE r.person = ? AND r.read_at IS NOT NULL AND p.area != 'course'
			 ORDER BY r.read_at`
		)
		.bind(person)
		.all<{ page_id: string; read_at: string }>();
	return rows.results.map((r) => ({ pageId: r.page_id, at: r.read_at }));
}

/** All of this person's reading, newest first, keyed by page id (and as a list). */
export async function readingFor(db: D1Database, person: string) {
	const rows = await db
		.prepare(
			`SELECT page_id, percent, at_block, updated_at, read_at FROM reading_progress
			 WHERE person = ? ORDER BY updated_at DESC`
		)
		.bind(person)
		.all<Row>();
	const list = rows.results.map(toReading);
	return { list, byPage: new Map(list.map((r) => [r.pageId, r])) };
}
