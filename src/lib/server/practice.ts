// Practice results (docs/REFERENCE.md "Practice"): one row per person and drill, only ever added to, and
// a per-week round count so the small weekly XP can be capped. The person is always personKey,
// never a form field. Drill scores are worked out in the browser: they feed only the person's
// own small XP (capped), never a ranking, the rota or training, so they are clamped, not proved.
import { clampScore, DRILL_IDS, isDrillId, passed, type DrillId } from '#lib/practice/drills.js';
import { PRACTICE_XP } from '#lib/xp.js';
import { addDays, todayIso } from './db.js';

export interface DrillResult {
	drill: DrillId;
	best: number;
	last: number;
	plays: number;
	firstPassAt: string;
	cleanAt: string;
}

/** The Monday of the church week holding `day` (yyyy-MM-dd). */
export function weekOf(day: string): string {
	const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
	return addDays(day, -((dow + 6) % 7));
}

/** Two posts of the same drill closer than this are one round (a double tap or a retry). */
const REPEAT_MS = 3000;

export async function drillResults(db: D1Database, person: string): Promise<DrillResult[]> {
	if (!person) return [];
	const { results } = await db
		.prepare(
			`SELECT drill, best, last, plays, first_pass_at, clean_at FROM practice_results
			 WHERE person = ?`
		)
		.bind(person)
		.all<{
			drill: string;
			best: number;
			last: number;
			plays: number;
			first_pass_at: string | null;
			clean_at: string | null;
		}>();
	return results
		.filter((r) => isDrillId(r.drill))
		.map((r) => ({
			drill: r.drill as DrillId,
			best: r.best,
			last: r.last,
			plays: r.plays,
			firstPassAt: r.first_pass_at ?? '',
			cleanAt: r.clean_at ?? ''
		}))
		.sort((a, b) => DRILL_IDS.indexOf(a.drill) - DRILL_IDS.indexOf(b.drill));
}

export async function practiceWeeks(db: D1Database, person: string) {
	if (!person) return [];
	const { results } = await db
		.prepare(`SELECT week, rounds FROM practice_weeks WHERE person = ? ORDER BY week`)
		.bind(person)
		.all<{ week: string; rounds: number }>();
	return results;
}

export type RoundResult =
	| {
			ok: true;
			best: number;
			last: number;
			plays: number;
			/** XP this round added (0 once the week's rounds are used up). */
			xp: number;
			newBest: boolean;
	  }
	| { ok: false; message: string };

export async function recordRound(
	db: D1Database,
	person: string,
	drill: unknown,
	rawScore: unknown,
	now = new Date()
): Promise<RoundResult> {
	if (!person || !isDrillId(drill)) return { ok: false, message: 'That is not a drill.' };
	if (typeof rawScore !== 'number' || !Number.isFinite(rawScore))
		return { ok: false, message: 'That round had no score.' };
	const score = clampScore(rawScore);
	const at = now.toISOString();
	const before = await db
		.prepare(
			`SELECT best, last, plays, first_pass_at, last_at FROM practice_results
			 WHERE person = ? AND drill = ?`
		)
		.bind(person, drill)
		.first<{
			best: number;
			last: number;
			plays: number;
			first_pass_at: string | null;
			last_at: string;
		}>();
	if (before && now.getTime() - Date.parse(before.last_at) < REPEAT_MS) {
		return {
			ok: true,
			best: before.best,
			last: before.last,
			plays: before.plays,
			xp: 0,
			newBest: false
		};
	}
	await db
		.prepare(
			`INSERT INTO practice_results (person, drill, best, last, plays, first_pass_at, clean_at, last_at)
			 VALUES (?1, ?2, ?3, ?3, 1, ?4, ?5, ?6)
			 ON CONFLICT (person, drill) DO UPDATE SET
				best = MAX(practice_results.best, excluded.best),
				last = excluded.last,
				plays = practice_results.plays + 1,
				first_pass_at = COALESCE(practice_results.first_pass_at, excluded.first_pass_at),
				clean_at = COALESCE(practice_results.clean_at, excluded.clean_at),
				last_at = excluded.last_at`
		)
		.bind(person, drill, score, passed(score) ? at : null, score === 100 ? at : null, at)
		.run();
	const week = weekOf(todayIso(now));
	await db
		.prepare(
			`INSERT INTO practice_weeks (person, week, rounds) VALUES (?, ?, 1)
			 ON CONFLICT (person, week) DO UPDATE SET rounds = practice_weeks.rounds + 1`
		)
		.bind(person, week)
		.run();
	const rounds = await db
		.prepare(`SELECT rounds FROM practice_weeks WHERE person = ? AND week = ?`)
		.bind(person, week)
		.first<{ rounds: number }>();
	const xp =
		((rounds?.rounds ?? 1) <= PRACTICE_XP.roundsPerWeek ? PRACTICE_XP.perRound : 0) +
		(passed(score) && !before?.first_pass_at ? PRACTICE_XP.firstPass : 0);
	return {
		ok: true,
		best: Math.max(before?.best ?? 0, score),
		last: score,
		plays: (before?.plays ?? 0) + 1,
		xp,
		newBest: !!before && score > before.best
	};
}
