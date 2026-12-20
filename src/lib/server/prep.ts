// Sunday content prep (D1: prep_series, prep_needs, prep_slides; migration 0154). App-owned:
// nothing goes to the Sheet, nobody is emailed or pushed. Archive, never delete. The person on
// every write is `locals.rota` (a name), and audit rows hold ids and counts only.
//
// Pictures come from the media library (`media:<id>`). A picture may be shown here only when it
// is ready for the public (release on file) or a leader ticks that nobody is in it, and never
// when it is held for an under-18 (docs/REFERENCE.md "Under 18s"). The media route serves such a picture
// to signed-in people through `isPrepMedia`.
import { byDayThenService } from '#lib/service-sort.js';
import { audit, addDays, getMeta, servicesInRange } from './db.js';
import { finishedToday } from '#lib/service-day.js';
import { getMedia, isPublicReady, isVideo, listMedia, mediaUrl, type Media } from './media.js';
import {
	cleanNeedInput,
	cleanSeriesInput,
	cleanSlideInput,
	defaultDue,
	needsAttention,
	slideLive,
	USUAL_NEEDS,
	type Need,
	type NeedStatus,
	type PrepChoice,
	type PrepProblem,
	type Series,
	type Slide
} from '#lib/prep.js';

type Ok<T> = { ok: true; value: T };
type Bad = { ok: false; problem: PrepProblem };

const nowIso = () => new Date().toISOString();
const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 12)}`;

// ---- pictures ----------------------------------------------------------------------------

/** Whether a library picture may be used here: not held, active, and released or "no people". */
export async function mediaUsable(
	db: D1Database,
	id: string,
	noPeople: boolean,
	opts: { imageOnly?: boolean } = {}
): Promise<boolean> {
	const m = await getMedia(db, id);
	return !!m && mediaRowUsable(m, noPeople, opts);
}

/** The same rule over a library row already read (Team news reads many covers with one query). */
export function mediaRowUsable(
	m: Media,
	noPeople: boolean,
	opts: { imageOnly?: boolean } = {}
): boolean {
	if (m.status !== 'active' || m.held) return false;
	if (opts.imageOnly && isVideo(m)) return false;
	return isPublicReady(m) || (noPeople && !!m.alt.trim());
}

/** True when this library item is live series art or a live slide (the media route serves it to
 *  signed-in people who may read prep). It was checked when it was put there. */
export async function isPrepMedia(db: D1Database, mediaId: string): Promise<boolean> {
	const r = await db
		.prepare(
			`SELECT 1 AS ok FROM prep_slides WHERE media = ?1 AND archived_at IS NULL
			 UNION ALL SELECT 1 FROM prep_series WHERE art_media = ?1 AND archived_at IS NULL LIMIT 1`
		)
		.bind(mediaId)
		.first();
	return !!r;
}

// ---- series ------------------------------------------------------------------------------

interface SeriesRow {
	id: string;
	title: string;
	first_sunday: string;
	last_sunday: string;
	preachers: string;
	art_due: string;
	art_status: string;
	art_media: string;
	art_no_people: number;
	updated_at: string;
	archived_at: string | null;
}

const toSeries = (r: SeriesRow): Series => ({
	id: r.id,
	title: r.title,
	firstSunday: r.first_sunday,
	lastSunday: r.last_sunday,
	preachers: r.preachers,
	artDue: r.art_due,
	artStatus: r.art_status as Series['artStatus'],
	artMedia: r.art_media,
	artNoPeople: !!r.art_no_people,
	updatedAt: r.updated_at,
	archivedAt: r.archived_at
});

export async function listSeries(
	db: D1Database,
	opts: { includeArchived?: boolean } = {}
): Promise<Series[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM prep_series ${opts.includeArchived ? '' : 'WHERE archived_at IS NULL'}
			 ORDER BY first_sunday, id`
		)
		.all<SeriesRow>();
	return results.map(toSeries);
}

export async function saveSeries(
	db: D1Database,
	id: string,
	raw: Record<string, unknown>,
	by: string
): Promise<Ok<Series> | Bad> {
	const c = cleanSeriesInput(raw);
	if (!c.ok) return c;
	const v = c.value;
	if (v.artMedia && !(await mediaUsable(db, v.artMedia, v.artNoPeople, { imageOnly: true })))
		return { ok: false, problem: 'people' };
	const at = nowIso();
	let sid = id;
	if (sid) {
		const r = await db
			.prepare(
				`UPDATE prep_series SET title=?, first_sunday=?, last_sunday=?, preachers=?, art_due=?,
				 art_status=?, art_media=?, art_no_people=?, updated_by=?, updated_at=?
				 WHERE id=? AND archived_at IS NULL`
			)
			.bind(
				v.title,
				v.firstSunday,
				v.lastSunday,
				v.preachers,
				v.artDue,
				v.artStatus,
				v.artMedia,
				v.artNoPeople ? 1 : 0,
				by,
				at,
				sid
			)
			.run();
		if (!r.meta.changes) return { ok: false, problem: 'missing' };
	} else {
		sid = newId('series');
		await db
			.prepare(
				`INSERT INTO prep_series (id, title, first_sunday, last_sunday, preachers, art_due,
				 art_status, art_media, art_no_people, created_by, created_at, updated_by, updated_at)
				 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
			)
			.bind(
				sid,
				v.title,
				v.firstSunday,
				v.lastSunday,
				v.preachers,
				v.artDue,
				v.artStatus,
				v.artMedia,
				v.artNoPeople ? 1 : 0,
				by,
				at,
				by,
				at
			)
			.run();
	}
	await audit(db, by, id ? 'prep.series.update' : 'prep.series.create', { id: sid });
	const row = await db.prepare(`SELECT * FROM prep_series WHERE id=?`).bind(sid).first<SeriesRow>();
	return { ok: true, value: toSeries(row!) };
}

export async function archiveSeries(db: D1Database, id: string, by: string): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE prep_series SET archived_at=?, archived_by=? WHERE id=? AND archived_at IS NULL`
		)
		.bind(nowIso(), by, id)
		.run();
	if (r.meta.changes) await audit(db, by, 'prep.series.archive', { id });
	return !!r.meta.changes;
}

/** Undo for Archive: the series is back among the live ones. False when it is not archived. */
export async function restoreSeries(db: D1Database, id: string, by: string): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE prep_series SET archived_at=NULL, archived_by=NULL WHERE id=? AND archived_at IS NOT NULL`
		)
		.bind(id)
		.run();
	if (r.meta.changes) await audit(db, by, 'prep.series.restore', { id });
	return !!r.meta.changes;
}

// ---- what we need ------------------------------------------------------------------------

interface NeedRow {
	id: string;
	sunday: string;
	service: string;
	what: string;
	from_who: string;
	due_at: string;
	status: string;
	updated_at: string;
}

const toNeed = (r: NeedRow): Need => ({
	id: r.id,
	sunday: r.sunday,
	service: r.service,
	what: r.what,
	from: r.from_who,
	dueAt: r.due_at,
	status: r.status as NeedStatus,
	updatedAt: r.updated_at
});

export async function listNeeds(db: D1Database, from: string, to: string): Promise<Need[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM prep_needs WHERE archived_at IS NULL AND sunday >= ? AND sunday <= ?
			 ORDER BY sunday, service, due_at, id`
		)
		.bind(from, to)
		.all<NeedRow>();
	return byDayThenService(results.map(toNeed), (n) => ({ date: n.sunday, service: n.service }));
}

export async function saveNeed(
	db: D1Database,
	id: string,
	raw: Record<string, unknown>,
	by: string
): Promise<Ok<Need> | Bad> {
	const c = cleanNeedInput(raw);
	if (!c.ok) return c;
	const v = c.value;
	const at = nowIso();
	let nid = id;
	if (nid) {
		const r = await db
			.prepare(
				`UPDATE prep_needs SET sunday=?, service=?, what=?, from_who=?, due_at=?, status=?,
				 updated_by=?, updated_at=? WHERE id=? AND archived_at IS NULL`
			)
			.bind(v.sunday, v.service, v.what, v.from, v.dueAt, v.status, by, at, nid)
			.run();
		if (!r.meta.changes) return { ok: false, problem: 'missing' };
	} else {
		nid = newId('need');
		await db
			.prepare(
				`INSERT INTO prep_needs (id, sunday, service, what, from_who, due_at, status,
				 created_by, created_at, updated_by, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`
			)
			.bind(nid, v.sunday, v.service, v.what, v.from, v.dueAt, v.status, by, at, by, at)
			.run();
	}
	await audit(db, by, id ? 'prep.need.update' : 'prep.need.create', { id: nid });
	const row = await db.prepare(`SELECT * FROM prep_needs WHERE id=?`).bind(nid).first<NeedRow>();
	return { ok: true, value: toNeed(row!) };
}

/** One tap on a row: waiting, in or not needed. A guarded write; false when it is gone. */
export async function setNeedStatus(
	db: D1Database,
	id: string,
	status: NeedStatus,
	by: string
): Promise<boolean> {
	if (!['waiting', 'in', 'not-needed'].includes(status)) return false;
	const r = await db
		.prepare(
			`UPDATE prep_needs SET status=?, updated_by=?, updated_at=? WHERE id=? AND archived_at IS NULL`
		)
		.bind(status, by, nowIso(), id)
		.run();
	if (r.meta.changes) await audit(db, by, 'prep.need.status', { id, status });
	return !!r.meta.changes;
}

export async function archiveNeed(db: D1Database, id: string, by: string): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE prep_needs SET archived_at=?, archived_by=? WHERE id=? AND archived_at IS NULL`
		)
		.bind(nowIso(), by, id)
		.run();
	if (r.meta.changes) await audit(db, by, 'prep.need.archive', { id });
	return !!r.meta.changes;
}

/** Undo for Remove: puts an archived thing back on the list. False when it is not archived. */
export async function restoreNeed(db: D1Database, id: string, by: string): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE prep_needs SET archived_at=NULL, archived_by=NULL WHERE id=? AND archived_at IS NOT NULL`
		)
		.bind(id)
		.run();
	if (r.meta.changes) await audit(db, by, 'prep.need.restore', { id });
	return !!r.meta.changes;
}

/** Add the usual four for a Sunday, skipping any already there (same words, same service). */
export async function addUsualNeeds(
	db: D1Database,
	sunday: string,
	service: string,
	by: string
): Promise<number> {
	const have = new Set(
		(await listNeeds(db, sunday, sunday)).filter((n) => n.service === service).map((n) => n.what)
	);
	let added = 0;
	for (const u of USUAL_NEEDS) {
		if (have.has(u.what)) continue;
		const r = await saveNeed(
			db,
			'',
			{ sunday, service, what: u.what, from: u.from, dueAt: defaultDue(sunday) },
			by
		);
		if (r.ok) added++;
	}
	return added;
}

/** The "Needs you" input: waiting needs due within a day, soonest first. Never throws. */
export async function needsForQueue(
	db: D1Database,
	now: Date,
	today: string
): Promise<{ id: string; what: string; sunday: string; from: string; dueAt: string }[]> {
	try {
		const list = await listNeeds(db, today, addDays(today, 21));
		// Once today's services are over there is nothing left to chase for them.
		const [rows, meta] = await Promise.all([servicesInRange(db, today, today), getMeta(db)]);
		const done = rows.length > 0 && rows.every((s) => finishedToday(now, s, meta?.setup));
		return list
			.filter((n) => needsAttention(n, now) && !(done && n.sunday === today))
			.map((n) => ({ id: n.id, what: n.what, sunday: n.sunday, from: n.from, dueAt: n.dueAt }));
	} catch {
		return [];
	}
}

// ---- the loop ----------------------------------------------------------------------------

interface SlideRow {
	id: string;
	title: string;
	kind: string;
	media: string;
	no_people: number;
	starts_on: string;
	ends_on: string;
	position: number;
	seconds: number;
	archived_at: string | null;
}

const toSlide = (r: SlideRow): Slide => ({
	id: r.id,
	title: r.title,
	kind: r.kind as Slide['kind'],
	media: r.media,
	noPeople: !!r.no_people,
	startsOn: r.starts_on,
	endsOn: r.ends_on,
	position: r.position,
	seconds: r.seconds,
	archivedAt: r.archived_at
});

/** Every slide that is not archived, in loop order (live or not: leaders see all). */
export async function listSlides(db: D1Database): Promise<Slide[]> {
	const { results } = await db
		.prepare(`SELECT * FROM prep_slides WHERE archived_at IS NULL ORDER BY position, id`)
		.all<SlideRow>();
	return results.map(toSlide);
}

export async function saveSlide(
	db: D1Database,
	id: string,
	raw: Record<string, unknown>,
	by: string
): Promise<Ok<Slide> | Bad> {
	const c = cleanSlideInput(raw);
	if (!c.ok) return c;
	const v = c.value;
	const m = await getMedia(db, v.media);
	if (!m || m.status !== 'active' || m.held) return { ok: false, problem: 'media' };
	if (!(await mediaUsable(db, v.media, v.noPeople))) return { ok: false, problem: 'people' };
	const at = nowIso();
	let sid = id;
	if (sid) {
		const r = await db
			.prepare(
				`UPDATE prep_slides SET title=?, kind=?, media=?, no_people=?, starts_on=?, ends_on=?,
				 seconds=?, updated_by=?, updated_at=? WHERE id=? AND archived_at IS NULL`
			)
			.bind(
				v.title,
				v.kind,
				v.media,
				v.noPeople ? 1 : 0,
				v.startsOn,
				v.endsOn,
				v.seconds,
				by,
				at,
				sid
			)
			.run();
		if (!r.meta.changes) return { ok: false, problem: 'missing' };
	} else {
		sid = newId('slide');
		const last = await db
			.prepare(`SELECT COALESCE(MAX(position), 0) AS p FROM prep_slides WHERE archived_at IS NULL`)
			.first<{ p: number }>();
		await db
			.prepare(
				`INSERT INTO prep_slides (id, title, kind, media, no_people, starts_on, ends_on, position,
				 seconds, created_by, created_at, updated_by, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
			)
			.bind(
				sid,
				v.title,
				v.kind,
				v.media,
				v.noPeople ? 1 : 0,
				v.startsOn,
				v.endsOn,
				(last?.p ?? 0) + 1,
				v.seconds,
				by,
				at,
				by,
				at
			)
			.run();
	}
	await audit(db, by, id ? 'prep.slide.update' : 'prep.slide.create', { id: sid });
	const row = await db.prepare(`SELECT * FROM prep_slides WHERE id=?`).bind(sid).first<SlideRow>();
	return { ok: true, value: toSlide(row!) };
}

/** Move a slide one place earlier or later by swapping positions with its neighbour. */
export async function moveSlide(
	db: D1Database,
	id: string,
	dir: 'up' | 'down',
	by: string
): Promise<boolean> {
	const all = await listSlides(db);
	const i = all.findIndex((s) => s.id === id);
	const j = dir === 'up' ? i - 1 : i + 1;
	if (i < 0 || j < 0 || j >= all.length) return false;
	// Renumber 1..n so equal positions can never leave a swap doing nothing.
	const order = all.map((s) => s.id);
	[order[i], order[j]] = [order[j], order[i]];
	await db.batch(
		order.map((sid, k) =>
			db.prepare(`UPDATE prep_slides SET position=? WHERE id=?`).bind(k + 1, sid)
		)
	);
	await audit(db, by, 'prep.slide.move', { id, dir });
	return true;
}

export async function archiveSlide(db: D1Database, id: string, by: string): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE prep_slides SET archived_at=?, archived_by=? WHERE id=? AND archived_at IS NULL`
		)
		.bind(nowIso(), by, id)
		.run();
	if (r.meta.changes) await audit(db, by, 'prep.slide.archive', { id });
	return !!r.meta.changes;
}

/**
 * Library pictures (or clips) a leader may pick, newest first, never a held one. A picture with
 * no release is listed too, marked, because a leader can tick "nobody is in it" (an announcement
 * graphic); its thumbnail shows only to people who may open the whole library.
 */
export async function prepChoices(
	db: D1Database,
	kind: 'image' | 'any',
	mayOpenLibrary: boolean
): Promise<PrepChoice[]> {
	const list = await listMedia(db, kind === 'image' ? { kind: 'image' } : {});
	return list
		.filter((m) => !m.held && m.alt.trim())
		.slice(0, 120)
		.map((m) => {
			const ready = isPublicReady(m);
			return {
				ref: `media:${m.id}`,
				src: !isVideo(m) && (ready || mayOpenLibrary) ? mediaUrl(m.id, m.sizes[0] ?? 0) : null,
				title: m.alt,
				meta: `${isVideo(m) ? 'Clip' : 'Picture'}, ${ready ? 'release on file' : 'no release: tick nobody is in it'}`
			};
		});
}

/**
 * What the projector shows today: live slides, in order, whose picture is still usable (a
 * picture that lost its release or was held since drops off by itself). Countdown first.
 */
export async function loopFor(db: D1Database, today: string): Promise<Slide[]> {
	const live = (await listSlides(db)).filter((s) => slideLive(s, today));
	const out: Slide[] = [];
	for (const s of live) if (await mediaUsable(db, s.media, s.noPeople)) out.push(s);
	return out.sort(
		(a, b) =>
			(a.kind === 'countdown' ? 0 : 1) - (b.kind === 'countdown' ? 0 : 1) || a.position - b.position
	);
}
