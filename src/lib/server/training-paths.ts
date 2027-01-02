// Learning paths (documents of kind 'path', one per job) and who has done which step
// (training_progress). A coordinator's Sunday sign-off also moves the Training tab up through
// the signed setTraining action, so the Sheet stays the master for the matrix.
import {
	TRAINING_JOBS,
	TRAINING_INFO,
	isSheetTrainingJob,
	type TrainingJob
} from '#lib/admin-info.js';
import type { Action, ActionResult, Training } from '#lib/rota-types.js';
import { startHere, type Guide } from '#lib/content/learn.js';
import type { JobKey } from '#lib/content/hub.js';
import { jobInUse } from '#lib/catalog.js';
import {
	STEP_INFO,
	isStepKind,
	matrixAfterSignOff,
	selfTicked,
	signedOff,
	starterSteps,
	waitingForSignOff,
	type PathStep,
	type ProgressMark
} from '#lib/training-paths.js';
import { createDocument, getBySlug, getPublished, isSlug, type Doc } from './documents.js';
import { passedByPerson } from './courses.js';
import { audit, getMeta, listPeople, listTraining } from './db.js';
import { jobTeam, onAnyRota, onTeamRota } from '#lib/rota-teams.js';
import { getTrainingLinks } from './training-links.js';
import { LEVEL_WORDS, levelOf } from '#lib/person-edit.js';
import { trainingRow } from '#lib/training-row.js';

export const PATH_KIND = 'path';
export const MAX_STEPS = 20;
const MAX_TITLE = 120;
const MAX_REF = 300;
const MAX_NOTE = 200;

export const isTrainingJob = (v: unknown): v is TrainingJob =>
	typeof v === 'string' && (TRAINING_JOBS as readonly string[]).includes(v);

const LEARN_JOB: Record<TrainingJob, JobKey> = {
	camera: 'cam',
	sound: 'sound',
	pro: 'pp',
	stream: 'stream',
	photo: 'photo',
	video: 'video'
};

/** The starter path with the job's start-here video filled in. */
export function defaultPath(
	job: TrainingJob,
	guides?: Guide[]
): { title: string; body: string; steps: PathStep[] } {
	const video = startHere(LEARN_JOB[job], guides);
	return {
		title: `Learning ${TRAINING_INFO[job].job}`,
		body: '',
		steps: starterSteps(job).map((s) =>
			s.kind === 'video' && video ? { ...s, ref: video.href } : s
		)
	};
}

export type StepsProblem = 'too-many' | 'bad-step' | 'no-title' | 'too-long' | 'bad-ref' | 'repeat';

export const STEPS_PROBLEM_WORDS: Record<StepsProblem, string> = {
	'too-many': `A path can have up to ${MAX_STEPS} steps.`,
	'bad-step': 'One of the steps is not a kind the path knows.',
	'no-title': 'Every step needs a few words saying what to do.',
	'too-long': 'One of the steps is too long. Keep each one to a short line.',
	'bad-ref': 'A guide step needs a guide picked, and a video step an address starting https://.',
	repeat: 'Two steps have the same id. Reload the page and try again.'
};

/** Check steps from the editor (or stored meta). Trims text; refuses anything off-shape. */
export function cleanSteps(
	input: unknown
): { ok: true; steps: PathStep[] } | { ok: false; problem: StepsProblem } {
	if (!Array.isArray(input)) return { ok: false, problem: 'bad-step' };
	if (input.length > MAX_STEPS) return { ok: false, problem: 'too-many' };
	const steps: PathStep[] = [];
	const seen = new Set<string>();
	for (const raw of input) {
		if (!raw || typeof raw !== 'object') return { ok: false, problem: 'bad-step' };
		const r = raw as Record<string, unknown>;
		const id = String(r.id ?? '').trim();
		if (!/^[a-z0-9-]{1,40}$/.test(id) || !isStepKind(r.kind))
			return { ok: false, problem: 'bad-step' };
		if (seen.has(id)) return { ok: false, problem: 'repeat' };
		seen.add(id);
		const title = String(r.title ?? '').trim();
		const ref = String(r.ref ?? '').trim();
		if (!title) return { ok: false, problem: 'no-title' };
		if (title.length > MAX_TITLE || ref.length > MAX_REF) return { ok: false, problem: 'too-long' };
		if (r.kind === 'guide' && ref && !isSlug(ref)) return { ok: false, problem: 'bad-ref' };
		if (r.kind === 'course' && ref && !isSlug(ref)) return { ok: false, problem: 'bad-ref' };
		if (r.kind === 'video' && ref && !/^https:\/\/\S+$/.test(ref))
			return { ok: false, problem: 'bad-ref' };
		steps.push({ id, kind: r.kind, title, ref: signedOff(r.kind) ? '' : ref });
	}
	return { ok: true, steps };
}

const stepsOf = (meta: unknown): PathStep[] => {
	const r = cleanSteps((meta as { steps?: unknown } | null)?.steps ?? []);
	return r.ok ? r.steps : [];
};

export interface LivePath {
	job: TrainingJob;
	title: string;
	body: string;
	steps: PathStep[];
	/** False while nobody has published this job's path yet (the starter path shows). */
	published: boolean;
}

/** What volunteers follow: the published path, or the starter path until one is published. */
export async function livePath(db: D1Database, job: TrainingJob): Promise<LivePath> {
	const p = await getPublished(db, PATH_KIND, job);
	if (p) return { job, title: p.title, body: p.body, steps: stepsOf(p.meta), published: true };
	return { job, ...defaultPath(job, (await getTrainingLinks(db)).guides), published: false };
}

/**
 * Every job's path, in use only: a job a team has stopped using leaves the Academy (its path and
 * the steps already ticked stay stored, and come back with "Bring back"). `retired` keeps them,
 * for what was earned before (xp).
 */
export async function livePaths(
	db: D1Database,
	opts: { retired?: boolean } = {}
): Promise<LivePath[]> {
	const jobs = opts.retired ? TRAINING_JOBS : TRAINING_JOBS.filter((j) => jobInUse(j));
	return Promise.all(jobs.map((j) => livePath(db, j)));
}

/** The editor's working copy, created from the starter path the first time it is opened. */
export async function pathDoc(db: D1Database, job: TrainingJob, by: string): Promise<Doc> {
	const have = await getBySlug(db, PATH_KIND, job);
	if (have) return have;
	const d = defaultPath(job, (await getTrainingLinks(db)).guides);
	const r = await createDocument(
		db,
		{ kind: PATH_KIND, slug: job, title: d.title, body: d.body, meta: { steps: d.steps } },
		by
	);
	if (r.ok) return r.doc;
	// Two editors opened it at once: the other one's create won.
	const again = await getBySlug(db, PATH_KIND, job);
	if (!again) throw new Error(`Could not create the ${job} path`);
	return again;
}

export const docSteps = (d: Doc) => stepsOf(d.meta);

// ---- Progress -------------------------------------------------------------------------

export interface ProgressRow extends ProgressMark {
	id: string;
	person: string;
	job: TrainingJob;
	kind: string;
	note: string;
	sheet: string | null;
}

interface Row {
	id: string;
	person: string;
	job: string;
	step_id: string;
	kind: string;
	sunday: string | null;
	note: string;
	done_at: string;
	done_by: string;
	sheet: string | null;
}

const toRow = (r: Row): ProgressRow => ({
	id: r.id,
	person: r.person,
	job: r.job as TrainingJob,
	stepId: r.step_id,
	kind: r.kind,
	sunday: r.sunday,
	note: r.note,
	doneAt: r.done_at,
	doneBy: r.done_by,
	sheet: r.sheet
});

/** Steps still counted as done (not taken back), oldest first. One person, or everyone. */
export async function progressFor(db: D1Database, person?: string): Promise<ProgressRow[]> {
	const sql = `SELECT id, person, job, step_id, kind, sunday, note, done_at, done_by, sheet
		FROM training_progress WHERE undone_at IS NULL ${person ? 'AND person = ?' : ''}
		ORDER BY done_at`;
	const st = db.prepare(sql);
	const { results } = await (person ? st.bind(person) : st).all<Row>();
	return results.map(toRow);
}

async function current(db: D1Database, person: string, job: string, stepId: string) {
	return db
		.prepare(
			`SELECT id FROM training_progress WHERE person = ? AND job = ? AND step_id = ? AND undone_at IS NULL`
		)
		.bind(person, job, stepId)
		.first<{ id: string }>();
}

export type TickOutcome =
	{ ok: true; message: string } | { ok: false; status: number; message: string };

/** A volunteer ticks (or unticks) a guide or video step on their own path. */
export async function tickSelf(
	db: D1Database,
	person: string,
	job: TrainingJob,
	stepId: string,
	done: boolean,
	now = new Date()
): Promise<TickOutcome> {
	const step = (await livePath(db, job)).steps.find((s) => s.id === stepId);
	if (!step) return { ok: false, status: 404, message: 'That step is no longer on the path.' };
	if (step.kind === 'course')
		return { ok: false, status: 400, message: 'This step ticks itself when you pass the course.' };
	if (!selfTicked(step.kind)) {
		return { ok: false, status: 403, message: 'A leader signs off the Sunday steps.' };
	}
	const have = await current(db, person, job, stepId);
	const at = now.toISOString();
	if (done && !have) {
		await db
			.prepare(
				`INSERT INTO training_progress (id, person, job, step_id, kind, done_at, done_by)
				 VALUES (?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(crypto.randomUUID(), person, job, stepId, step.kind, at, person)
			.run();
	}
	if (!done && have) {
		await db
			.prepare(`UPDATE training_progress SET undone_at = ?, undone_by = ? WHERE id = ?`)
			.bind(at, person, have.id)
			.run();
	}
	return { ok: true, message: done ? 'Ticked. Well done.' : 'Tick taken off.' };
}

/** The Training tab row for a person: full name first, then rota name (`#lib/training-row.ts`). */
export { trainingRow };

/**
 * Training tab name -> rota name, for linking a Training row to the person's profile. Uses
 * trainingRow, so a row links to the same person whose profile shows it. Rows nobody on the
 * Roster matches are left out (they show as plain text).
 */
export function trainingProfiles(
	training: Training[],
	people: { rota: string; full: string }[]
): Record<string, string> {
	const out: Record<string, string> = {};
	for (const p of people) {
		const row = trainingRow(training, p);
		if (row && !(row.name in out)) out[row.name] = p.rota;
	}
	return out;
}

export interface SignOffDeps {
	db: D1Database;
	callAction: (a: Action) => Promise<ActionResult>;
	refresh?: () => Promise<unknown>;
}

export interface SignOffInput {
	by: string;
	person: { rota: string; full: string };
	job: TrainingJob;
	stepId: string;
	sunday: string;
	note: string;
	training: Training[];
	/**
	 * The Sheet's Training jobs beyond the four (`meta.trainingJobs`, contract 1.7): Photo and Video
	 * reach Training G:H only when the Sheet lists them. Read from the copy when left out.
	 */
	trainingJobs?: readonly string[] | null;
	/** The `by` the Sheet hears for a Creative mark (sheet-by.ts); the record keeps `by`. */
	sheetBy?: string;
}

/**
 * A coordinator signs off a Sunday step. Records it in D1 first (the record is ours), then,
 * if the step moves the Training tab up, sends setTraining with the value the copy showed as
 * `expected`. The tab is never lowered; a refusal leaves the sign-off and says what happened.
 */
export async function signOff(
	deps: SignOffDeps,
	input: SignOffInput,
	now = new Date()
): Promise<TickOutcome> {
	const { db } = deps;
	const step = (await livePath(db, input.job)).steps.find((s) => s.id === input.stepId);
	if (!step) return { ok: false, status: 404, message: 'That step is no longer on the path.' };
	if (!signedOff(step.kind)) {
		return {
			ok: false,
			status: 400,
			message: 'Volunteers tick the guide and video steps themselves.'
		};
	}
	if (!/^\d{4}-\d{2}-\d{2}$/.test(input.sunday)) {
		return { ok: false, status: 400, message: 'Pick the Sunday it happened.' };
	}
	if (input.note.length > MAX_NOTE)
		return { ok: false, status: 400, message: 'That note is too long.' };
	if (await current(db, input.person.rota, input.job, step.id)) {
		return { ok: false, status: 409, message: 'That step is already signed off.' };
	}

	const row = trainingRow(input.training, input.person);
	const was = row?.[input.job] ?? '';
	// Photo and Video reach the Training tab (G:H) when the Sheet has those columns (contract 1.7);
	// otherwise the sign-off is recorded here only.
	const extra =
		input.trainingJobs !== undefined ? input.trainingJobs : (await getMeta(db))?.trainingJobs;
	const sheetJob = isSheetTrainingJob(input.job, extra) ? input.job : null;
	const target = sheetJob ? matrixAfterSignOff(was, step.kind) : null;
	let sheet: string = 'unchanged';
	let words = '';
	if (target && !row) {
		sheet = 'failed';
		words = ' They have no training marks yet; the hub adds them on Monday.';
	} else if (target && row && sheetJob) {
		const res = await deps.callAction({
			action: 'setTraining',
			by: input.sheetBy ?? input.by,
			name: row.name,
			job: sheetJob,
			value: target,
			expected: was
		});
		if (res.ok) {
			sheet = target;
			words = ` Their level on ${TRAINING_INFO[input.job].job} is now ${LEVEL_WORDS[levelOf(target)]}.`;
		} else {
			sheet = 'failed';
			words =
				res.reason === 'stale'
					? ' Someone changed their mark a moment ago, so it was left as it is. Check it under Levels on Team training.'
					: ' Their level could not be changed just now. Change it under Levels on Team training.';
		}
	}

	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO training_progress (id, person, job, step_id, kind, sunday, note, done_at, done_by, sheet)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			crypto.randomUUID(),
			input.person.rota,
			input.job,
			step.id,
			step.kind,
			input.sunday,
			input.note.trim(),
			at,
			input.by,
			sheet
		)
		.run();
	await audit(db, input.by, 'trainingSignOff', {
		person: input.person.rota,
		job: input.job,
		step: step.id,
		sheet
	});
	if (sheet !== 'unchanged' && sheet !== 'failed') {
		try {
			await deps.refresh?.();
		} catch (e) {
			console.error('[training] refresh after sign-off failed', (e as Error).message);
		}
	}
	return {
		ok: true,
		// Only the first letter drops: "Sunday" keeps its capital.
		message: `Signed off: ${STEP_INFO[step.kind].label.replace(/^./, (c) => c.toLowerCase())}.${words}`
	};
}

/** Takes a sign-off back (kept as history). The Training tab is left as it is: say so. */
export async function undoSignOff(
	db: D1Database,
	by: string,
	person: string,
	job: TrainingJob,
	stepId: string,
	now = new Date()
): Promise<TickOutcome> {
	const have = await current(db, person, job, stepId);
	if (!have) return { ok: false, status: 404, message: 'That step is not signed off.' };
	await db
		.prepare(`UPDATE training_progress SET undone_at = ?, undone_by = ? WHERE id = ?`)
		.bind(now.toISOString(), by, have.id)
		.run();
	await audit(db, by, 'trainingSignOff:undo', { person, job, step: stepId });
	return {
		ok: true,
		message:
			'Sign-off taken back. Their level stays as it is: change it under Levels on Team training if it needs it.'
	};
}

/**
 * People whose next step on a path they have started is a coordinator's sign-off (the
 * overview's queue). Jobs the Training tab already calls Trained are left out, and so is
 * anyone not on rota.
 */
export async function signOffsWaiting(
	db: D1Database
): Promise<{ person: string; job: string; key: TrainingJob }[]> {
	const [marks, passed] = await Promise.all([progressFor(db), passedByPerson(db)]);
	if (!marks.length && !passed.size) return [];
	const [paths, people, training] = await Promise.all([
		livePaths(db),
		listPeople(db),
		listTraining(db)
	]);
	const out: { person: string; job: string; key: TrainingJob }[] = [];
	for (const p of people) {
		// Either rota (rota-teams.ts): a Creative-only person waits for a Photo or Video sign-off,
		// never an AV one.
		if (!onAnyRota(p)) continue;
		const row = trainingRow(training, p);
		for (const path of paths) {
			if (!onTeamRota(p, jobTeam(path.job))) continue;
			const mine = marks.filter((m) => m.person === p.rota && m.job === path.job);
			if (waitingForSignOff(path.steps, mine, row?.[path.job], passed.get(p.rota))) {
				out.push({ person: p.rota, job: TRAINING_INFO[path.job].job, key: path.job });
			}
		}
	}
	return out;
}
