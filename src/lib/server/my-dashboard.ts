// The extra cards on My Sundays: "Your year" (src/lib/my-year.ts), "Your next learning step"
// and whether this week's order of worship has come in. Reads the mirror and app tables for
// the signed-in person only; never anyone else's numbers.
import { STEP_INFO } from '#lib/training-paths.js';
import { myYear, paceLine, type MyYear } from '#lib/my-year.js';
import { TRAINING_JOBS, type TrainingJob } from '#lib/admin-info.js';
import { jobKeyOf } from '#lib/catalog.js';
import { JOBS } from '#lib/team.js';
import { listPeople, listTraining, servicesInRange, sundaysFor } from './db.js';
import { jobPaths } from './people-profile.js';
import { livePaths, progressFor, trainingRow } from './training-paths.js';
import { passedCourses } from './courses.js';
import { docsForSunday } from './worship-docs.js';
import { sharedOrdersBetween } from './service-orders.js';
import { jobTeam } from '#lib/rota-teams.js';
import type { LeaderTeam } from '#lib/capabilities.js';

export interface MyYearCard extends MyYear {
	pace: ReturnType<typeof paceLine>;
}

export async function loadMyYear(db: D1Database, rota: string, today: string): Promise<MyYearCard> {
	const y = today.slice(0, 4);
	const [rows, people] = await Promise.all([
		servicesInRange(db, `${y}-01-01`, `${y}-12-31`),
		listPeople(db)
	]);
	const me = people.find((p) => p.rota === rota);
	const year = myYear(rows, rota, today, me?.maxPerMonth);
	return { ...year, pace: paceLine(year) };
}

export interface NextStep {
	job: TrainingJob;
	label: string;
	tone: 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	title: string;
	kind: string;
	/** "Read a guide", "A coordinator signs it off." */
	who: string;
	/** What the step opens, as the path stores it ('' for a Sunday step). */
	ref: string;
	done: number;
	total: number;
	/**
	 * The day they are down for this job before they are trained on it: "Start here". '' when that
	 * is not why it was picked, and when nobody has said how trained they are and no step is ticked
	 * (somebody who has served for years is never told to start).
	 */
	on: string;
	/** Every step in order, so a page can show how short the way is. */
	outline: { title: string; state: 'done' | 'next' | 'todo' }[];
}

/** A job somebody is down for, and the day. */
export interface AheadJob {
	job: TrainingJob;
	date: string;
}

/** The jobs on a person's next six dates, soonest first (never a day they are away). */
export async function aheadJobs(db: D1Database, rota: string, today: string): Promise<AheadJob[]> {
	return (await sundaysFor(db, rota, today, 6))
		.filter((s) => !s.away)
		.flatMap((s) =>
			s.jobs.map((k) => ({
				job: jobKeyOf(JOBS[k].role) as TrainingJob,
				date: s.service.date.slice(0, 10)
			}))
		);
}

/** The same from rows a page has already read (home's own dates), so it costs no read. */
export const aheadFrom = (
	cards: readonly { date: string; away: boolean; jobs: readonly { role: string }[] }[]
): AheadJob[] =>
	cards
		.filter((c) => !c.away)
		.flatMap((c) =>
			c.jobs.map((j) => ({ job: jobKeyOf(j.role) as TrainingJob, date: c.date.slice(0, 10) }))
		);

/**
 * The next unticked step of the path to follow: a job they are down for and not trained on yet
 * (`ahead`, soonest first: "where do I start?"), else a job the Training tab says they are
 * learning, else one they have begun and not finished. Null when there is none (trained on all
 * they do, or never started and not on the rota), so the card hides.
 */
export async function nextLearningStep(
	db: D1Database,
	rota: string,
	prefer?: LeaderTeam,
	ahead: readonly AheadJob[] = []
): Promise<NextStep | null> {
	return nextStepFrom(await learningPaths(db, rota), prefer, ahead);
}

/**
 * The person's job paths with their progress, whatever the workspace: every read starts at once
 * (the passed courses too), so a page that learns the workspace later (`/my`) can start this
 * first and apply `prefer` with `nextStepFrom` when it knows.
 */
export async function learningPaths(
	db: D1Database,
	rota: string
): Promise<ReturnType<typeof jobPaths>> {
	const [people, training, paths, marks, passed] = await Promise.all([
		listPeople(db),
		listTraining(db),
		livePaths(db),
		progressFor(db, rota),
		passedCourses(db, rota)
	]);
	const me = people.find((p) => p.rota === rota);
	const row = me ? trainingRow(training, me) : undefined;
	const levels = Object.fromEntries(TRAINING_JOBS.map((j) => [j, row?.[j] ?? '']));
	return jobPaths(paths, marks, levels, passed);
}

/**
 * The one step to carry on with, from paths already worked out (the Academy shares the XP read).
 * `prefer`: the workspace's team; only its jobs are looked at (Photo and Video in Creative), so the
 * Creative home never offers the Sound path, as home leaves out the other workspace's modules.
 */
export function nextStepFrom(
	all: ReturnType<typeof jobPaths>,
	prefer?: LeaderTeam,
	ahead: readonly AheadJob[] = []
): NextStep | null {
	const open = all.filter(
		(p) => p.nextId && p.level !== 'Trained' && (!prefer || jobTeam(p.job) === prefer)
	);
	const soon = ahead.find((a) => open.some((p) => p.job === a.job));
	const pick =
		open.find((p) => p.job === soon?.job) ??
		open.find((p) => p.level === 'Training') ??
		open.find((p) => p.done > 0 && p.done < p.total);
	if (!pick) return null;
	const step = pick.steps.find((s) => s.id === pick.nextId)!;
	return {
		job: pick.job,
		label: pick.label,
		tone: pick.tone as NextStep['tone'],
		title: step.title,
		kind: STEP_INFO[step.kind].label,
		who: STEP_INFO[step.kind].hint,
		ref: step.ref,
		done: pick.done,
		total: pick.total,
		on: pick.job === soon?.job && (pick.level || pick.done) ? soon.date : '',
		outline: pick.steps.map((s) => ({
			title: s.title,
			state: s.mark ? 'done' : s.id === pick.nextId ? 'next' : 'todo'
		}))
	};
}

/** True once the planner's order of worship for that Sunday has come in. */
export async function orderArrived(db: D1Database, date: string | null): Promise<boolean> {
	if (!date) return false;
	try {
		const day = date.slice(0, 10);
		// An order a leader shared in the hub counts as arrived, like the planner's file.
		if ((await sharedOrdersBetween(db, day, day)).length) return true;
		return (await docsForSunday(db, day)).some((d) => d.kind === 'order');
	} catch {
		return false;
	}
}
