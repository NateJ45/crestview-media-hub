// A move on the Training board. It is not a second write path: it picks the Sunday step that
// means the move (shadow or beside for Learning, alone for Trained) and runs the existing
// signOff, which records it and sends setTraining with the copy's value as `expected`. The
// rules (up only) are checked here again, on the server, whatever the page allowed.
import { TRAINING_INFO, type TrainingJob } from '#lib/admin-info.js';
import type { Action, ActionResult, Person, Training } from '#lib/rota-types.js';
import { checkBoardMove, lastSunday } from '#lib/training-board.js';
import { trainingData } from './admin-data.js';
import { todayIso } from './db.js';
import { peopleList } from './people-profile.js';
import {
	isTrainingJob,
	livePath,
	signOff,
	trainingRow,
	undoSignOff,
	type SignOffDeps,
	type TickOutcome
} from './training-paths.js';

export interface BoardMoveInput {
	/** The coordinator's rota name. */
	by: string;
	/** The Training tab name on the card. */
	name: string;
	job: unknown;
	to: unknown;
	/** yyyy-MM-dd: the Sunday the step happened. */
	sunday: string;
	training: Training[];
	people: Person[];
}

export async function boardMove(deps: SignOffDeps, input: BoardMoveInput): Promise<TickOutcome> {
	const { job } = input;
	if (!isTrainingJob(job))
		return { ok: false, status: 400, message: 'That job is not one we train for.' };
	const row = input.training.find((t) => t.name === input.name);
	if (!row) return { ok: false, status: 404, message: 'That person is not on the Training tab.' };
	const person = input.people.find((p) => trainingRow(input.training, p)?.name === row.name);
	if (!person)
		return {
			ok: false,
			status: 409,
			message: 'Nobody on the Roster matches that Training row, so change it on the table.'
		};
	const check = checkBoardMove(row[job as TrainingJob] ?? '', input.to);
	if (!check.ok) return { ok: false, status: 400, message: check.message };

	const path = await livePath(deps.db, job);
	const step = check.kinds
		.map((k) => path.steps.find((s) => s.kind === k))
		.find((s): s is NonNullable<typeof s> => !!s);
	if (!step)
		return {
			ok: false,
			status: 409,
			message: `The ${TRAINING_INFO[job].job} learning path has no step for that. Add one on Learning paths, or use the table.`
		};

	const seen: { res?: ActionResult } = {};
	const r = await signOff(
		{
			...deps,
			callAction: async (a: Action) => (seen.res = await deps.callAction(a))
		},
		{
			by: input.by,
			person,
			job,
			stepId: step.id,
			sunday: input.sunday,
			note: 'Moved on the Training board',
			training: input.training
		}
	);
	if (!r.ok) return r;
	// The Training tab is the point of a move: if the Sheet said no, take the record back so
	// the same move can be tried again, and tell the card to go back.
	const res = seen.res;
	if (res && !res.ok) {
		await undoSignOff(deps.db, input.by, person.rota, job, step.id);
		return {
			ok: false,
			status: 502,
			message:
				res.reason === 'stale'
					? 'The Training tab changed in the Sheet a moment ago, so nothing was changed. Reload and try again.'
					: 'The rota Sheet could not be updated just now, so nothing was changed. Please try again.'
		};
	}
	return r;
}

/**
 * What the AV training board draws, read once for both places that show it: the leaders'
 * /admin/training and the Academy's Team training (DESIGN.md "Team training"). The Training tab
 * copy, its level words, each person's learning-path progress per job (for the cards) and the
 * Sunday a sign-off defaults to. Photo and Video are on the Creative desk, so no extra jobs.
 */
export async function trainingBoardData(db: D1Database) {
	const [base, people] = await Promise.all([trainingData(db), peopleList(db)]);
	const progress: Record<string, Record<string, { done: number; total: number }>> = {};
	for (const p of people) {
		progress[p.rota] = Object.fromEntries(
			p.jobs.map((j) => [j.job, { done: j.done, total: j.total }])
		);
	}
	return {
		...base,
		trainingJobs: [] as string[],
		progress,
		signOffSunday: lastSunday(todayIso())
	};
}
