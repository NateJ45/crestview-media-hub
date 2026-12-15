// Assigned learning (docs/REFERENCE.md "Assigned learning", table `learning_assigned`, migration 0152).
// A leader (`learning.assign`) gives a course, a guide, a job path or a link to Roster people.
// The giver and the person are always from locals or the Roster, never a free name. Progress is
// READ from course_progress, reading_progress and training_progress; only a link keeps a tick of
// its own, set by the person. Nothing here writes the Training tab or the rota, nothing is
// emailed or pushed, rows are ended and never deleted, and audit rows hold ids and counts only.
import { TRAINING_JOBS } from '#lib/admin-info.js';
import {
	boardState,
	cleanDue,
	cleanNote,
	courseState,
	dueWords,
	guideState,
	isAssignKind,
	linkState,
	MAX_PEOPLE,
	pathState,
	type AssignKind,
	type AssignState,
	type BoardState
} from '#lib/learning-assign.js';
import { getTrainingLinks } from './training-links.js';
import { courseProgress } from '#lib/courses.js';
import { audit, listPeople, todayIso } from './db.js';
import { attempts, lessonMarks, liveCourses, passedCourses } from './courses.js';
import { livePath, livePaths, progressFor } from './training-paths.js';
import { getPageBySlug } from './wiki.js';

export interface Assigned {
	id: string;
	batch: string;
	kind: AssignKind;
	ref: string;
	title: string;
	person: string;
	by: string;
	note: string;
	due: string;
	createdAt: string;
	linkDoneAt: string | null;
}

interface Row {
	id: string;
	batch: string;
	kind: string;
	ref: string;
	title: string;
	person: string;
	by_person: string;
	note: string;
	due_on: string;
	created_at: string;
	link_done_at: string | null;
}

const COLS = `id, batch, kind, ref, title, person, by_person, note, due_on, created_at, link_done_at`;

const toAssigned = (r: Row): Assigned => ({
	id: r.id,
	batch: r.batch,
	kind: (isAssignKind(r.kind) ? r.kind : 'link') as AssignKind,
	ref: r.ref,
	title: r.title,
	person: r.person,
	by: r.by_person,
	note: r.note,
	due: r.due_on,
	createdAt: r.created_at,
	linkDoneAt: r.link_done_at
});

// ---- What can be given ------------------------------------------------------------------

export interface Thing {
	kind: AssignKind;
	ref: string;
	title: string;
	/** A short second line for the picker (a job, a source). */
	hint: string;
}

/** Every link a leader may give: only addresses already in the training links documents. */
async function linkThings(db: D1Database): Promise<Thing[]> {
	const l = await getTrainingLinks(db);
	const out: Thing[] = [];
	for (const g of l.guides)
		if (g.href.startsWith('https://'))
			out.push({ kind: 'link', ref: g.href, title: g.title, hint: g.source });
	for (const p of l.churchfront)
		if (p.href.startsWith('https://'))
			out.push({ kind: 'link', ref: p.href, title: p.title, hint: 'Churchfront' });
	for (const grp of l.creative)
		for (const it of grp.items)
			if (it.href.startsWith('https://'))
				out.push({ kind: 'link', ref: it.href, title: it.title, hint: grp.title });
	const seen = new Set<string>();
	return out.filter((t) => (seen.has(t.ref) ? false : (seen.add(t.ref), true)));
}

/** Resolve a kind and ref to a live thing, or null when it is not there to give. */
export async function resolveThing(
	db: D1Database,
	kind: AssignKind,
	ref: string
): Promise<Thing | null> {
	if (kind === 'course') {
		const c = (await liveCourses(db)).find((x) => x.slug === ref);
		return c ? { kind, ref, title: c.title, hint: 'Course' } : null;
	}
	if (kind === 'guide') {
		const p = await getPageBySlug(db, ref);
		return p && p.area !== 'course' ? { kind, ref, title: p.title, hint: 'Guide' } : null;
	}
	if (kind === 'path') {
		if (!(TRAINING_JOBS as readonly string[]).includes(ref)) return null;
		const p = await livePath(db, ref as (typeof TRAINING_JOBS)[number]);
		return { kind, ref, title: p.title, hint: 'Job path' };
	}
	return (await linkThings(db)).find((t) => t.ref === ref) ?? null;
}

/** The picker: live courses, published guides, the job paths and the training links. */
export async function catalogue(db: D1Database): Promise<Thing[]> {
	const [courses, links, paths, guides] = await Promise.all([
		liveCourses(db),
		linkThings(db),
		// What a leader may assign: paths of jobs still in use.
		livePaths(db),
		db
			.prepare(
				`SELECT slug, title FROM wiki_pages
				 WHERE archived_at IS NULL AND unpublished = 0 AND area != 'course' ORDER BY title`
			)
			.all<{ slug: string; title: string }>()
	]);
	return [
		...courses.map((c): Thing => ({ kind: 'course', ref: c.slug, title: c.title, hint: 'Course' })),
		...paths.map((p): Thing => ({ kind: 'path', ref: p.job, title: p.title, hint: 'Job path' })),
		...guides.results.map((g): Thing => ({
			kind: 'guide',
			ref: g.slug,
			title: g.title,
			hint: 'Guide'
		})),
		...links
	];
}

// ---- Giving and ending --------------------------------------------------------------------

export type GiveResult =
	| { ok: true; given: number; skipped: number; message: string }
	| { ok: false; status: number; message: string };

export interface GiveInput {
	by: string;
	kind: unknown;
	ref: unknown;
	/** Rota names. */
	to: readonly string[];
	note?: unknown;
	due?: unknown;
}

export async function assignLearning(
	db: D1Database,
	v: GiveInput,
	now = new Date()
): Promise<GiveResult> {
	const by = v.by.trim();
	if (!by) return { ok: false, status: 400, message: 'Sign in again to give this.' };
	if (!isAssignKind(v.kind) || typeof v.ref !== 'string' || !v.ref)
		return { ok: false, status: 400, message: 'Choose what to give.' };
	const today = todayIso(now);
	const due = cleanDue(v.due, today);
	if (due === null)
		return {
			ok: false,
			status: 400,
			message: 'Pick a date that is today or later, or leave it empty.'
		};
	const thing = await resolveThing(db, v.kind, v.ref);
	if (!thing) return { ok: false, status: 404, message: 'That is not there to give any more.' };
	const roster = new Set((await listPeople(db)).map((p) => p.rota));
	const to = [...new Set(v.to)].filter((n) => roster.has(n));
	if (!to.length) return { ok: false, status: 400, message: 'Choose at least one person.' };
	if (to.length > MAX_PEOPLE)
		return { ok: false, status: 400, message: `Give it to up to ${MAX_PEOPLE} people at a time.` };
	const note = cleanNote(v.note);
	const batch = crypto.randomUUID();
	const at = now.toISOString();
	// The live index makes a repeat for the same person and thing a no-op, never a second row.
	const rows = await db.batch(
		to.map((p) =>
			db
				.prepare(
					`INSERT OR IGNORE INTO learning_assigned
					 (id, batch, kind, ref, title, person, by_person, note, due_on, created_at)
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
				)
				.bind(crypto.randomUUID(), batch, thing.kind, thing.ref, thing.title, p, by, note, due, at)
		)
	);
	const given = rows.filter((r) => r.meta?.changes).length;
	const skipped = to.length - given;
	if (given)
		await audit(db, by, 'learning.assign', { batch, kind: thing.kind, ref: thing.ref, given });
	return {
		ok: true,
		given,
		skipped,
		message: given
			? skipped
				? `Given to ${given}. ${skipped} already had it.`
				: given === 1
					? 'Given to 1 person.'
					: `Given to ${given} people.`
			: 'They all have it already.'
	};
}

/** End one person's assignment (it leaves their list and the board; the row stays). */
export async function endAssignment(db: D1Database, id: string, by: string, now = new Date()) {
	const r = await db
		.prepare(
			`UPDATE learning_assigned SET ended_at = ?, ended_by = ? WHERE id = ? AND ended_at IS NULL`
		)
		.bind(now.toISOString(), by, id)
		.run();
	const done = (r.meta?.changes ?? 0) > 0;
	if (done) await audit(db, by, 'learning.end', { id });
	return done;
}

/** A person ticks (or takes back) a link they were given. Only their own, only a link. */
export async function tickLink(
	db: D1Database,
	person: string,
	id: string,
	done: boolean,
	now = new Date()
) {
	const r = await db
		.prepare(
			`UPDATE learning_assigned SET link_done_at = ?
			 WHERE id = ? AND person = ? AND kind = 'link' AND ended_at IS NULL`
		)
		.bind(done ? now.toISOString() : null, id, person)
		.run();
	return (r.meta?.changes ?? 0) > 0;
}

// ---- Reading: progress derived from the existing tables -------------------------------

export interface Item extends Assigned {
	state: AssignState;
	/** "2 of 5 lessons", "3 of 6 steps" or ''. */
	detail: string;
	dueWords: string;
	/** Where "Open" goes. A link goes to its own address. */
	href: string;
}

interface Ctx {
	courses: Awaited<ReturnType<typeof liveCourses>>;
	marks: Awaited<ReturnType<typeof lessonMarks>>;
	tries: Awaited<ReturnType<typeof attempts>>;
	steps: Awaited<ReturnType<typeof progressFor>>;
	paths: Map<string, Awaited<ReturnType<typeof livePath>>>;
	/** guide slug to its page id, then reading by "person|pageId". */
	pageIds: Map<string, string>;
	reading: Map<string, { percent: number; readAt: string | null }>;
	passed: Set<string>;
}

async function loadCtx(db: D1Database, rows: Assigned[], person?: string): Promise<Ctx> {
	const needs = (k: AssignKind) => rows.some((r) => r.kind === k);
	const [courses, marks, tries, steps, paths, pages, reading, passedRows] = await Promise.all([
		needs('course') || needs('path') ? liveCourses(db) : Promise.resolve([]),
		needs('course') ? lessonMarks(db, person) : Promise.resolve([]),
		needs('course') ? attempts(db, person) : Promise.resolve([]),
		needs('path') ? progressFor(db, person) : Promise.resolve([]),
		needs('path') ? Promise.all(TRAINING_JOBS.map((j) => livePath(db, j))) : Promise.resolve([]),
		needs('guide')
			? db
					.prepare(`SELECT id, slug FROM wiki_pages WHERE archived_at IS NULL AND unpublished = 0`)
					.all<{ id: string; slug: string }>()
			: Promise.resolve({ results: [] as { id: string; slug: string }[] }),
		needs('guide')
			? db
					.prepare(`SELECT person, page_id, percent, read_at FROM reading_progress`)
					.all<{ person: string; page_id: string; percent: number; read_at: string | null }>()
			: Promise.resolve({
					results: [] as {
						person: string;
						page_id: string;
						percent: number;
						read_at: string | null;
					}[]
				}),
		needs('path')
			? db
					.prepare(`SELECT DISTINCT person, course FROM course_attempts WHERE passed = 1`)
					.all<{ person: string; course: string }>()
			: Promise.resolve({ results: [] as { person: string; course: string }[] })
	]);
	return {
		courses,
		marks,
		tries,
		steps,
		paths: new Map(paths.map((p) => [p.job as string, p])),
		pageIds: new Map(pages.results.map((p) => [p.slug, p.id])),
		reading: new Map(
			reading.results.map((r) => [
				`${r.person}|${r.page_id}`,
				{ percent: r.percent, readAt: r.read_at }
			])
		),
		passed: new Set(passedRows.results.map((r) => `${r.person}|${r.course}`))
	};
}

/** The state of one assignment, or null when the thing is no longer there to show. */
function derive(a: Assigned, c: Ctx): { state: AssignState; detail: string; href: string } | null {
	if (a.kind === 'link') return { state: linkState(a.linkDoneAt), detail: '', href: a.ref };
	if (a.kind === 'course') {
		const course = c.courses.find((x) => x.slug === a.ref);
		if (!course) return null;
		const mine = c.marks
			.filter((m) => m.person === a.person && m.course === a.ref)
			.map((m) => m.lessonId);
		const tries = c.tries.filter((t) => t.person === a.person && t.course === a.ref);
		const p = courseProgress(course.meta, mine, tries);
		return {
			state: courseState({ done: p.done, passed: p.passed, tried: tries.length > 0 }),
			detail: p.total ? `${p.done} of ${p.total} lessons` : '',
			href: `/my/learn/c/${a.ref}`
		};
	}
	if (a.kind === 'guide') {
		const id = c.pageIds.get(a.ref);
		if (!id) return null;
		return {
			state: guideState(c.reading.get(`${a.person}|${id}`)),
			detail: '',
			href: `/wiki/${a.ref}`
		};
	}
	const path = c.paths.get(a.ref);
	if (!path) return null;
	const ticked = new Set(
		c.steps.filter((s) => s.person === a.person && s.job === a.ref).map((s) => s.stepId)
	);
	for (const s of path.steps)
		if (s.kind === 'course' && s.ref && c.passed.has(`${a.person}|${s.ref}`)) ticked.add(s.id);
	const done = path.steps.filter((s) => ticked.has(s.id)).length;
	return {
		state: pathState(done, path.steps.length),
		detail: path.steps.length ? `${done} of ${path.steps.length} steps` : '',
		href: `/my/learn/paths?job=${a.ref}`
	};
}

async function liveRows(db: D1Database, person?: string): Promise<Assigned[]> {
	const st = db.prepare(
		`SELECT ${COLS} FROM learning_assigned WHERE ended_at IS NULL ${person ? 'AND person = ?' : ''}
		 ORDER BY created_at DESC, id`
	);
	const { results } = await (person ? st.bind(person) : st).all<Row>();
	return results.map(toAssigned);
}

/** Your own list: what leaders gave you, newest first, each with where you are. */
export async function assignedFor(
	db: D1Database,
	person: string,
	today = todayIso()
): Promise<Item[]> {
	if (!person) return [];
	const rows = await liveRows(db, person);
	if (!rows.length) return [];
	const ctx = await loadCtx(db, rows, person);
	const out: Item[] = [];
	for (const a of rows) {
		const d = derive(a, ctx);
		if (d) out.push({ ...a, ...d, dueWords: dueWords(a.due, d.state, today) });
	}
	return out;
}

export interface BoardPerson {
	person: string;
	state: BoardState;
	items: Item[];
}

/** The leaders' board: every Roster person with their assignments and one calm state. */
export async function boardFor(db: D1Database, today = todayIso()): Promise<BoardPerson[]> {
	const [people, rows] = await Promise.all([listPeople(db), liveRows(db)]);
	const ctx = await loadCtx(db, rows);
	const byPerson = new Map<string, Item[]>();
	for (const a of rows) {
		const d = derive(a, ctx);
		if (!d) continue;
		const list = byPerson.get(a.person) ?? [];
		list.push({ ...a, ...d, dueWords: dueWords(a.due, d.state, today) });
		byPerson.set(a.person, list);
	}
	return people
		.map((p) => p.rota)
		.sort((x, y) => x.localeCompare(y))
		.map((person) => {
			const items = byPerson.get(person) ?? [];
			return { person, items, state: boardState(items, today) };
		});
}

/** What "For you" shows: still-open assignments, never done ones. */
export async function openAssigned(db: D1Database, person: string, today = todayIso()) {
	return (await assignedFor(db, person, today)).filter((i) => i.state !== 'done');
}
