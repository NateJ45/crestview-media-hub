// A move on the Training board. It is not a second write path: it picks the Sunday step that
// means the move (shadow or beside for Learning, alone for Trained) and runs the existing
// signOff, which records it and sends setTraining with the copy's value as `expected`. The
// rules (up only) are checked here again, on the server, whatever the page allowed.
import { SHEET_TRAINING_JOBS, TRAINING_INFO, type TrainingJob } from '#lib/admin-info.js';
import { jobInUse } from '#lib/catalog.js';
import { onTeamRota } from '#lib/rota-teams.js';
import { allSlots, trainingJobOf } from '#lib/slots.js';
import type { Action, ActionResult, Person, Training } from '#lib/rota-types.js';
import { checkBoardMove, lastSunday, stageOfLevel } from '#lib/training-board.js';
import { learnersNow, type DayOn } from '#lib/training-now.js';
import { trainingData } from './admin-data.js';
import { passedByPerson } from './courses.js';
import { addDays, listPeople, servicesInRange, todayIso } from './db.js';
import { findPerson, jobPaths } from './people-profile.js';
import {
	isTrainingJob,
	livePath,
	livePaths,
	progressFor,
	signOff,
	trainingRow,
	undoSignOff,
	type SignOffDeps,
	type SignOffInput,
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

/**
 * A sign-off whose point is the training mark: if the mark could not be saved, the record is taken
 * back too, so the same press can be tried again and nothing is half done.
 */
async function signOffWhole(
	deps: SignOffDeps,
	input: SignOffInput & { job: TrainingJob }
): Promise<TickOutcome> {
	const seen: { res?: ActionResult } = {};
	const r = await signOff(
		{ ...deps, callAction: async (a: Action) => (seen.res = await deps.callAction(a)) },
		input
	);
	if (!r.ok) return r;
	const res = seen.res;
	if (res && !res.ok) {
		await undoSignOff(deps.db, input.by, input.person.rota, input.job, input.stepId);
		return {
			ok: false,
			status: 502,
			message:
				res.reason === 'stale'
					? 'Someone changed this mark a moment ago, so nothing was changed. Reload and try again.'
					: 'The training marks could not be saved just now, so nothing was changed. Please try again.'
		};
	}
	return r;
}

export interface RowSignOff {
	/** The leader's rota name. */
	by: string;
	/** The learner's rota name. */
	person: string;
	job: unknown;
	step: string;
	/** yyyy-MM-dd: the day they were on the job. */
	sunday: string;
	/** What the training mark said before, for the Undo. */
	was: string;
	training: Training[];
	people: Person[];
}

/** "Sign off" on a row at the top of Team training: their next step, through `signOff`. */
export async function signOffRow(deps: SignOffDeps, input: RowSignOff): Promise<TickOutcome> {
	const { job } = input;
	if (!isTrainingJob(job))
		return { ok: false, status: 400, message: 'That job is not one we train for.' };
	const person = findPerson(input.people, input.person);
	if (!person) return { ok: false, status: 404, message: 'That person is not on the team list.' };
	return signOffWhole(deps, {
		by: input.by,
		person,
		job,
		stepId: input.step,
		sunday: input.sunday,
		note: '',
		training: input.training
	});
}

/**
 * Undo, a moment after: the record is taken back and, when that sign-off moved the training mark,
 * the mark goes back to what it said. `undoSignOff` on a person's page leaves the mark alone and
 * says so; a press of Undo means "as it was". The mark is only put back while it still says what the
 * sign-off wrote, so a later change by somebody else is never lost.
 */
export async function takeBackRow(deps: SignOffDeps, input: RowSignOff): Promise<TickOutcome> {
	const { job } = input;
	if (!isTrainingJob(job))
		return { ok: false, status: 400, message: 'That job is not one we train for.' };
	const person = findPerson(input.people, input.person);
	if (!person) return { ok: false, status: 404, message: 'That person is not on the team list.' };
	const mark = (await progressFor(deps.db, person.rota)).find(
		(m) => m.job === job && m.stepId === input.step
	);
	const r = await undoSignOff(deps.db, input.by, person.rota, job, input.step);
	if (!r.ok) return r;
	const wrote = mark?.sheet === 'Training' || mark?.sheet === 'Trained' ? mark.sheet : '';
	const was = stageOfLevel(input.was) === 'learning' ? 'Training' : 'Not trained';
	if (!wrote || wrote === was) return { ok: true, message: 'Taken back.' };
	const row = trainingRow(input.training, person);
	const res = row
		? await deps.callAction({
				action: 'setTraining',
				by: input.by,
				name: row.name,
				job,
				value: was,
				expected: wrote
			})
		: null;
	if (!res?.ok)
		return {
			ok: false,
			status: 502,
			message: `The sign-off is taken back, but the level still says ${wrote}. Change it under Levels.`
		};
	try {
		await deps.refresh?.();
	} catch (e) {
		console.error('[training] refresh after an undo failed', (e as Error).message);
	}
	return { ok: true, message: 'Taken back.' };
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

	// The Training tab is the point of a move: if the Sheet said no, the card goes back.
	return signOffWhole(deps, {
		by: input.by,
		person,
		job,
		stepId: step.id,
		sunday: input.sunday,
		note: 'Moved on the Training board',
		training: input.training
	});
}

/** Days looked back for a day on the job (a season), and ahead for the next one. */
const LOOK_BACK = 84;
const LOOK_AHEAD = 56;

/**
 * What Team training's first view draws (DESIGN.md "Team training"): the training marks, their level
 * words, everybody who is under way with the day they were last on that job (`learners`, for the top
 * and for the cards) and the Sunday a board move defaults to. A passed course counts as its step
 * done, as it does on the person's own path. Photo and Video are on the Creative desk: no extra jobs.
 */
export async function trainingBoardData(db: D1Database, today = todayIso()) {
	const [base, people, paths, marks, passed, services] = await Promise.all([
		trainingData(db),
		listPeople(db),
		livePaths(db),
		progressFor(db),
		passedByPerson(db),
		servicesInRange(db, addDays(today, -LOOK_BACK), addDays(today, LOOK_AHEAD))
	]);
	const av = paths.filter(
		(p) => (SHEET_TRAINING_JOBS as readonly string[]).includes(p.job) && jobInUse(p.job)
	);
	const days: DayOn[] = services.flatMap((s) => [
		...allSlots(s.slots, s.date)
			.filter((k) => s.slots[k])
			.map((k) => ({ date: s.date, person: String(s.slots[k]), job: trainingJobOf(k) })),
		...(s.learning ? [{ date: s.date, person: s.learning, job: '' }] : [])
	]);
	const learners = learnersNow(
		people
			.filter((p) => onTeamRota(p, 'av'))
			.map((p) => {
				const row = trainingRow(base.training, p);
				return {
					person: p.rota,
					paths: jobPaths(
						av,
						marks.filter((m) => m.person === p.rota),
						Object.fromEntries(av.map((x) => [x.job, row?.[x.job] ?? ''])),
						passed.get(p.rota)
					)
				};
			}),
		days,
		today
	);
	return {
		...base,
		trainingJobs: [] as string[],
		learners,
		signOffSunday: lastSunday(today)
	};
}
