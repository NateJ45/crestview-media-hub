// The extra cards on My Sundays: "Your year" (src/lib/my-year.ts), "Your next learning step"
// and whether this week's order of worship has come in. Reads the mirror and app tables for
// the signed-in person only; never anyone else's numbers.
import { STEP_INFO } from '#lib/training-paths.js';
import { myYear, paceLine, type MyYear } from '#lib/my-year.js';
import { TRAINING_JOBS } from '#lib/admin-info.js';
import { listPeople, listTraining, servicesInRange } from './db.js';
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
	job: string;
	label: string;
	tone: 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	title: string;
	kind: string;
	/** "Read a guide", "A coordinator signs it off." */
	who: string;
	done: number;
	total: number;
}

/**
 * The next unticked step of a path you are on: a job the Training tab says you are learning,
 * else one you have begun and not finished. Null when there is none (trained on all you do,
 * or never started), so the card hides.
 */
export async function nextLearningStep(
	db: D1Database,
	rota: string,
	prefer?: LeaderTeam
): Promise<NextStep | null> {
	return nextStepFrom(await learningPaths(db, rota), prefer);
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
	prefer?: LeaderTeam
): NextStep | null {
	const open = all.filter((p) => p.nextId && p.level !== 'Trained');
	const choose = (list: typeof open) =>
		list.find((p) => p.level === 'Training') ?? list.find((p) => p.done > 0 && p.done < p.total);
	const pick = choose(prefer ? open.filter((p) => jobTeam(p.job) === prefer) : open);
	if (!pick) return null;
	const step = pick.steps.find((s) => s.id === pick.nextId)!;
	return {
		job: pick.job,
		label: pick.label,
		tone: pick.tone as NextStep['tone'],
		title: step.title,
		kind: STEP_INFO[step.kind].label,
		who: STEP_INFO[step.kind].hint,
		done: pick.done,
		total: pick.total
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
