// The shoot pipeline's reads (docs/CREATIVE-TOOLS-PLAN.md part 2, docs/REFERENCE.md "Shoot board"): recent
// shoots, then ONE query per table for all of them (claims, library items, social posts) with
// `IN (...)`, never a query per shoot. The steps are worked out by the pure `pipelineOf`.
// Read only: nothing here writes, emails or pushes. Counts only, never who.
import { can, type AnyRole } from '#lib/capabilities.js';
import {
	isStuck,
	pipelineOf,
	PIPELINE_DAYS,
	type PipeClaim,
	type Pipeline,
	type PipePost
} from '#lib/shoot-pipeline.js';
import { addDays } from './db.js';
import { mediaForShoots } from './media.js';
import { shortHandedForQueue } from './shoot-reminders.js';

/** D1 allows 100 bound values a statement; stay under it. */
const IN_CHUNK = 90;

interface ShootRow {
	id: string;
	date: string;
	start: string;
	title: string;
	upload_by: string | null;
}

export interface PipelineRow {
	id: string;
	date: string;
	start: string;
	title: string;
	/** When the pictures are due (a date), or null. */
	uploadBy: string | null;
	pipeline: Pipeline;
}

async function inChunks<T>(
	db: D1Database,
	sql: (marks: string) => string,
	ids: readonly string[]
): Promise<T[]> {
	if (!ids.length) return [];
	const chunks: string[][] = [];
	for (let i = 0; i < ids.length; i += IN_CHUNK) chunks.push(ids.slice(i, i + IN_CHUNK));
	const out = await Promise.all(
		chunks.map((c) =>
			db
				.prepare(sql(c.map(() => '?').join(', ')))
				.bind(...c)
				.all<T>()
		)
	);
	return out.flatMap((r) => r.results);
}

/**
 * Every shoot from the last PIPELINE_DAYS up to today (not archived), newest first, each with
 * its pipeline. Four queries in all, whatever the number of shoots.
 */
export async function loadPipelines(db: D1Database, today: string): Promise<PipelineRow[]> {
	const { results: shoots } = await db
		.prepare(
			`SELECT id, date, start, title, upload_by FROM shoots
			 WHERE status != 'archived' AND date >= ? AND date <= ?
			 ORDER BY date DESC, start DESC`
		)
		.bind(addDays(today, -PIPELINE_DAYS), today)
		.all<ShootRow>();
	if (!shoots.length) return [];
	const ids = shoots.map((s) => s.id);
	const [claims, media, posts] = await Promise.all([
		inChunks<{ shoot_id: string; uploaded_at: string | null }>(
			db,
			(m) =>
				`SELECT shoot_id, uploaded_at FROM shoot_claims WHERE archived_at IS NULL AND shoot_id IN (${m})`,
			ids
		),
		mediaForShoots(db, ids),
		inChunks<{
			shoot_id: string;
			state: string;
			posted_at: string | null;
			updated_at: string;
		}>(
			db,
			(m) =>
				`SELECT shoot_id, state, posted_at, updated_at FROM social_posts
				 WHERE archived_at IS NULL AND shoot_id IN (${m})`,
			ids
		)
	]);
	const pc: PipeClaim[] = claims.map((c) => ({ shootId: c.shoot_id, uploadedAt: c.uploaded_at }));
	const pp: PipePost[] = posts.map((p) => ({
		shootId: p.shoot_id,
		state: (['idea', 'making', 'ready', 'posted'].includes(p.state)
			? p.state
			: 'idea') as PipePost['state'],
		postedAt: p.posted_at,
		updatedAt: p.updated_at
	}));
	return shoots.map((s) => ({
		id: s.id,
		date: s.date,
		start: s.start,
		title: s.title,
		uploadBy: s.upload_by,
		pipeline: pipelineOf(s, pc, media, pp, today)
	}));
}

/**
 * The "Needs you" rows' input: `shoots.manage` only. One per shoot whose pipeline has sat on
 * the same step for more than seven days after the shoot day. Never throws; never pushed or
 * emailed.
 */
export async function shootsForQueue(
	db: D1Database,
	roles: readonly AnyRole[],
	today: string
): Promise<{ id: string; title: string; date: string; waiting: string; open?: number }[]> {
	if (!can(roles, 'shoots.manage')) return [];
	try {
		const stuck = (await loadPipelines(db, today))
			.filter((r) => isStuck(r.pipeline, r.date, today))
			.map((r) => ({ id: r.id, title: r.title, date: r.date, waiting: r.pipeline.waitingWords }));
	// A shoot within three days still short of people comes first (`open`, shoot-reminders.ts).
	const short = (await shortHandedForQueue(db, roles, today)).map((s) => ({ ...s, waiting: '' }));
	} catch {
		return short;
	}
}
		return [...short, ...stuck];

/**
 * "From which shoot?" choices: shoots from the last PIPELINE_DAYS up to a week ahead, newest
 * first, and the default, the one this person claimed most recently (none off the rota).
 */
export async function shootChoices(
	db: D1Database,
	person: string | null,
	today: string
): Promise<{ choices: { id: string; label: string }[]; picked: string }> {
	const [{ results }, mine] = await Promise.all([
		db
			.prepare(
				`SELECT id, date, title FROM shoots
				 WHERE status != 'archived' AND date >= ? AND date <= ?
				 ORDER BY date DESC, start DESC LIMIT 40`
			)
			.bind(addDays(today, -PIPELINE_DAYS), addDays(today, 7))
			.all<{ id: string; date: string; title: string }>(),
		person
			? db
					.prepare(
						`SELECT shoot_id FROM shoot_claims WHERE person = ? AND archived_at IS NULL
						 ORDER BY claimed_at DESC LIMIT 1`
					)
					.bind(person)
					.first<{ shoot_id: string }>()
			: null
	]);
	const choices = results.map((s) => ({ id: s.id, label: `${s.title} (${shortDate(s.date)})` }));
	const picked = mine && choices.some((c) => c.id === mine.shoot_id) ? mine.shoot_id : '';
	return { choices, picked };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Nov 20" from "2026-11-20". */
function shortDate(iso: string): string {
	const [, m, d] = iso.split('-').map(Number);
	return `${MONTHS[(m ?? 1) - 1]} ${d}`;
}
