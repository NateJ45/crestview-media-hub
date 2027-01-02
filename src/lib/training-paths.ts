// Learning paths: one ordered list of steps per job. Shared by the editor, the volunteer's
// /my/learn and the coordinator's people profiles. Pure, so the rules are tested on their own.
//
// Two kinds of step: ones the volunteer ticks themself (read a guide, watch a video) and the
// Sunday steps a coordinator signs off. Only a Sunday sign-off may move the Training tab, and
// only up: shadowing or doing it with someone beside you makes it "Training", doing it alone
// makes it "Trained". Nothing here ever writes "Not trained" or lowers a value.
import { jobName } from '#lib/catalog.js';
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
		hint: 'Ticks itself when you pass the final exam of that course.'
	},
	shadow: {
		label: 'Shadow someone on a Sunday',
		who: 'coordinator',
		hint: 'A leader signs it off.'
	},
	beside: {
		label: 'Do it with someone beside you',
		who: 'coordinator',
		hint: 'A leader signs it off.'
	},
	alone: { label: 'Do it on your own', who: 'coordinator', hint: 'A leader signs it off.' }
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

/**
 * Is this person waiting on a leader for this job? True when they have started the path (a
 * stored tick, or a course passed: `passed`), the Training tab does not already say Trained, and
 * the next step is one a leader signs off. The leaders' queue (`signOffsWaiting`), the top of Team
 * training (`learnersNow`) and the volunteer's own "have been told" line keep this one rule, so the
 * line is only ever shown when it is true.
 */
export function waitingForSignOff(
	steps: PathStep[],
	ticks: Pick<ProgressMark, 'stepId'>[],
	level: unknown,
	passed: ReadonlySet<string> = new Set()
): boolean {
	const marks = [
		...ticks,
		...steps.filter((s) => s.kind === 'course' && passed.has(s.ref)).map((s) => ({ stepId: s.id }))
	];
	if (!marks.length) return false;
	if (
		String(level ?? '')
			.trim()
			.toLowerCase() === 'trained'
	)
		return false;
	const next = pathProgress(steps, marks).next;
	return !!next && signedOff(next.kind);
}

/** A job as it reads mid-sentence: the built-in words, or a renamed job's name as written. */
function midWords(job: TrainingJob): string {
	const name = jobName(job);
	if (job === 'sound' && name === 'Sound') return 'sound desk';
	return ['Stream', 'Camera', 'Photo', 'Video'].includes(name) ? name.toLowerCase() : name;
}

/** "learn the sound desk", "learn ProPresenter": a job's whole path as one phrase. */
export function learnWords(job: TrainingJob): string {
	const w = midWords(job);
	return ['sound desk', 'stream', 'camera'].includes(w) ? `learn the ${w}` : `learn ${w}`;
}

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
	const w = midWords(job);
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
			{ id: 'beside', kind: 'beside', title: `Shoot ${w} with a leader beside you`, ref: '' }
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

/** The leaders who sign Sunday steps off, as one phrase for the words on a path. */
export interface LeaderWords {
	/** "Sam or Pat", "Sam, Pat or Jordan", one name, or "A leader" when none are known. */
	names: string;
	/** The same people together: "Sam and Pat", "Sam, Pat and Jordan". */
	all: string;
	/** One person (or "A leader"): the verb takes its singular form. */
	one: boolean;
}

/**
 * Setup C10's names (the root layout's `coordinators`) as first names, joined with "or" and with "and".
 * An empty or blank list gives "A leader".
 */
export function leaderWords(list: readonly string[] | null | undefined): LeaderWords {
	const firsts: string[] = [];
	for (const n of list ?? []) {
		const f = n.trim().split(/\s+/)[0];
		if (f && !firsts.includes(f)) firsts.push(f);
	}
	if (firsts.length === 0) return { names: 'A leader', all: 'A leader', one: true };
	if (firsts.length === 1) return { names: firsts[0], all: firsts[0], one: true };
	const last = firsts.pop();
	const rest = firsts.join(', ');
	return { names: `${rest} or ${last}`, all: `${rest} and ${last}`, one: false };
}

/**
 * The one grey sentence on a Sunday step that is not done yet. `ready` is true when every
 * earlier step is done (the leaders have then been told). Never says "locked".
 */
export function leaderStepHint(w: LeaderWords, ready: boolean): string {
	if (!ready) return `${w.names} signs this off after you have done it on a Sunday.`;
	return w.one
		? `You're ready. ${w.names} has been told and will sign this off on a Sunday you serve.`
		: `You're ready. ${w.all} have been told, and one of them will sign this off on a Sunday you serve.`;
}

/** "Next: <title>. Sam or Pat signs it off." for the docked bar on a Sunday step. */
export function leaderNextNote(title: string, w: LeaderWords): string {
	return `Next: ${title}. ${w.names} signs it off.`;
}

const SITE_NAMES: Record<string, string> = {
	'youtube.com': 'YouTube',
	'youtu.be': 'YouTube',
	'vimeo.com': 'Vimeo',
	'loom.com': 'Loom',
	'churchfront.com': 'Churchfront'
};

/**
 * A readable site name from a link's host ("www.youtube.com" is "YouTube"), or null when the
 * address is not a web address or its host has no name in it (an IP number, localhost).
 */
export function siteName(url: string): string | null {
	let host: string;
	try {
		const u = new URL(url);
		if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
		host = u.hostname.toLowerCase().replace(/^www\./, '');
	} catch {
		return null;
	}
	if (!host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':')) return null;
	const labels = host.split('.');
	// A two-part ending such as co.uk: the name is the label before it.
	const twoPart =
		labels.length > 2 &&
		labels[labels.length - 1].length === 2 &&
		labels[labels.length - 2].length <= 3;
	const root = labels.slice(twoPart ? -3 : -2).join('.');
	if (SITE_NAMES[root]) return SITE_NAMES[root];
	const name = labels[labels.length - (twoPart ? 3 : 2)];
	return name ? name.charAt(0).toUpperCase() + name.slice(1) : null;
}

/** The step of a learning path a guide is, as this person has it now (`guideStep` on the server). */
export interface GuideStep {
	job: TrainingJob;
	id: string;
	title: string;
	/** "Step 2 of 5". */
	n: number;
	total: number;
	done: boolean;
	/** The step after it, '' when nothing is left. */
	next: string;
	/** They are on that path already: begun, or marked as learning. */
	mine: boolean;
}

/** Where a step goes, and the words on its button. */
export interface StepDoor {
	href: string;
	label: string;
	/** Another site: opens in a new tab. */
	out?: boolean;
	/** One sentence beside it ("You are down for ProPresenter that day."). */
	note?: string;
}

/** What a step with something linked opens; null for a Sunday step or an empty link. */
export function stepDoor(s: Pick<PathStep, 'kind' | 'ref'>): StepDoor | null {
	if (!s.ref) return null;
	if (s.kind === 'guide') return { href: `/wiki/${s.ref}`, label: 'Open the guide' };
	if (s.kind === 'course') return { href: `/my/learn/c/${s.ref}`, label: 'Open the course' };
	if (s.kind !== 'video') return null;
	const site = siteName(s.ref);
	return {
		href: s.ref,
		label: site ? `Watch the video on ${site}` : 'Watch the video',
		out: true
	};
}

/**
 * The path a person's "My jobs" opens on (flow audit 8, AV member 8): the first job they are
 * rostered for in the coming weeks that they are not Trained on yet (`ahead`, soonest first,
 * the workspace's own jobs only); then learning, then begun, then the job they are next on, then
 * a job they hold, within the workspace's own jobs first; with nothing to go on, the
 * workspace's first job (Photo in Creative, Sound for the booth).
 */
export function firstJob<J extends string>(
	list: readonly { job: J; level: string; done: number; total: number }[],
	creative: boolean,
	creativeRota = false,
	ahead: readonly J[] = []
): J {
	const mine = (job: string) => (job === 'photo' || job === 'video') === creative;
	const ordered = [...list.filter((p) => mine(p.job)), ...list.filter((p) => !mine(p.job))];
	const coming = ahead.filter((j) => mine(j) && list.some((p) => p.job === j));
	const untrained = coming.find((j) => list.find((p) => p.job === j)?.level !== 'Trained');
	if (untrained) return untrained;
	const pick =
		ordered.find((p) => p.level === 'Training')?.job ??
		ordered.find((p) => p.done > 0 && p.done < p.total)?.job ??
		coming[0] ??
		ordered.find((p) => mine(p.job) && p.level === 'Trained')?.job;
	return pick ?? ((creative || creativeRota ? 'photo' : 'sound') as J);
}
