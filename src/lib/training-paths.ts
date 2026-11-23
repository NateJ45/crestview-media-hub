// Learning paths: one ordered list of steps per job. Shared by the editor, the volunteer's
// /my/learn and the coordinator's people profiles. Pure, so the rules are tested on their own.
//
// Two kinds of step: ones the volunteer ticks themself (read a guide, watch a video) and the
// Sunday steps a coordinator signs off. Only a Sunday sign-off may move the Training tab, and
// only up: shadowing or doing it with someone beside you makes it "Training", doing it alone
// makes it "Trained". Nothing here ever writes "Not trained" or lowers a value.
import type { TrainingJob } from './admin-info.js';

export type StepKind = 'guide' | 'video' | 'course' | 'shadow' | 'beside' | 'alone';
export const STEP_KINDS: readonly StepKind[] = [
	'guide',
	'video',
	'course',
	'shadow',
	'beside',
	'alone'
];

export interface PathStep {
	/** Stays the same when the step is renamed or moved, so ticks keep pointing at it. */
	id: string;
	kind: StepKind;
	title: string;
	/** A guide slug for `guide`, an https address for `video`, a course slug for `course`,
	 *  '' for the Sunday steps. */
	ref: string;
}

export const STEP_INFO: Record<
	StepKind,
	{ label: string; who: 'self' | 'auto' | 'coordinator'; hint: string }
> = {
	guide: { label: 'Read a guide', who: 'self', hint: 'You tick it when you have read it.' },
	video: { label: 'Watch a video', who: 'self', hint: 'You tick it when you have watched it.' },
	course: {
		label: 'Pass a course',
		who: 'auto',
		hint: 'Ticks itself when you pass the course quiz.'
	},
	shadow: {
		label: 'Shadow someone on a Sunday',
		who: 'coordinator',
		hint: 'A coordinator signs it off.'
	},
	beside: {
		label: 'Do it with someone beside you',
		who: 'coordinator',
		hint: 'A coordinator signs it off.'
	},
	alone: { label: 'Do it on your own', who: 'coordinator', hint: 'A coordinator signs it off.' }
};

export const isStepKind = (v: unknown): v is StepKind =>
	typeof v === 'string' && (STEP_KINDS as readonly string[]).includes(v);

export const selfTicked = (kind: StepKind) => STEP_INFO[kind].who === 'self';
/** A Sunday step a coordinator signs off (the only kind that moves the Training tab). */
export const signedOff = (kind: StepKind) => STEP_INFO[kind].who === 'coordinator';

/** Path steps of kind `course` count as done once that course is passed (never stored). */
export function courseMarks(steps: PathStep[], passed: ReadonlySet<string>, at = '') {
	return steps
		.filter((s) => s.kind === 'course' && s.ref && passed.has(s.ref))
		.map((s) => ({ stepId: s.id, sunday: null, doneAt: at, doneBy: '' }));
}

/** The Training tab values a sign-off may write. A subset of what the matrix allows. */
export type MatrixValue = 'Trained' | 'Training';

/**
 * What the Training tab should say after a coordinator signs off this step, or null to leave
 * it alone (a self step, already at that level, or already Trained: never lowered).
 */
export function matrixAfterSignOff(current: string, kind: StepKind): MatrixValue | null {
	if (!signedOff(kind)) return null;
	const target: MatrixValue = kind === 'alone' ? 'Trained' : 'Training';
	const now = current.trim();
	if (now === 'Trained') return null;
	if (now === target) return null;
	return target;
}

export interface ProgressMark {
	stepId: string;
	sunday: string | null;
	doneAt: string;
	doneBy: string;
}

export interface PathProgress {
	done: number;
	total: number;
	/** The first step not done yet, in path order. */
	next: PathStep | null;
}

export function pathProgress(
	steps: PathStep[],
	marks: Pick<ProgressMark, 'stepId'>[]
): PathProgress {
	const ids = new Set(marks.map((m) => m.stepId));
	const done = steps.filter((s) => ids.has(s.id)).length;
	return { done, total: steps.length, next: steps.find((s) => !ids.has(s.id)) ?? null };
}

const JOB_WORD: Record<TrainingJob, string> = {
	camera: 'camera',
	sound: 'sound desk',
	pro: 'ProPresenter',
	stream: 'stream',
	photo: 'photo',
	video: 'video'
};

const RULES = 'church-photo-rules';
const CREATIVE_PHOTO = {
	course: 'photo-101',
	courseTitle: 'Pass Photo 101',
	guides: [
		{ title: 'Read the shot lists', ref: 'creative/shot-lists' },
		{ title: 'Read low light basics', ref: 'creative/low-light-basics' }
	]
};
const CREATIVE_VIDEO = {
	course: 'video-101',
	courseTitle: 'Pass Video 101',
	guides: [
		{ title: 'Read short video and Reels', ref: 'creative/short-video-and-reels' },
		{ title: 'Read hand-off and naming', ref: 'creative/hand-off-and-naming' }
	]
};

/** The path a job starts with before anyone edits it. Editors change it from there. */
export function starterSteps(job: TrainingJob): PathStep[] {
	const w = JOB_WORD[job];
	if (job === 'photo' || job === 'video') {
		// The Creative team shoots a service or an event rather than running a desk: the photo
		// rules, the 101 course for the job, two guides, then a first shoot beside a coordinator.
		// Slugs only; the guides and courses are seeded from outside the repo.
		const c = job === 'photo' ? CREATIVE_PHOTO : CREATIVE_VIDEO;
		return [
			{ id: 'rules', kind: 'course', title: 'Pass the Church photo rules course', ref: RULES },
			{ id: 'course', kind: 'course', title: c.courseTitle, ref: c.course },
			{ id: 'guide-1', kind: 'guide', title: c.guides[0].title, ref: c.guides[0].ref },
			{ id: 'guide-2', kind: 'guide', title: c.guides[1].title, ref: c.guides[1].ref },
			{ id: 'beside', kind: 'beside', title: `Shoot ${w} with a coordinator beside you`, ref: '' }
		];
	}
	return [
		{ id: 'start-video', kind: 'video', title: `Watch the start-here video for ${w}`, ref: '' },
		{ id: 'start-guide', kind: 'guide', title: `Read our ${w} guide`, ref: '' },
		{ id: 'shadow', kind: 'shadow', title: `Shadow someone on the ${w}`, ref: '' },
		{ id: 'beside', kind: 'beside', title: `Run the ${w} with someone beside you`, ref: '' },
		{ id: 'alone', kind: 'alone', title: `Run the ${w} on your own`, ref: '' }
	];
}
