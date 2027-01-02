// Putting a job's learning path together (docs/DESIGN.md "Path editor"). Pure: the words a new step
// starts with, and what a step that opens something still needs before a volunteer can open it.
import type { TrainingJob } from './admin-info.js';
import type { LessonGuide } from './course-lessons.js';
import {
	matrixAfterSignOff,
	siteName,
	starterSteps,
	type PathStep,
	type StepKind
} from './training-paths.js';

/** A course a step may ask for. */
export interface PathCourse {
	slug: string;
	title: string;
	/** Published: anybody can take it. */
	live: boolean;
}

/** What a new step is, before it has an id. */
export type NewStep = Pick<PathStep, 'kind' | 'title' | 'ref'>;

export const guideStepFor = (g: Pick<LessonGuide, 'slug' | 'title'>): NewStep => ({
	kind: 'guide',
	title: `Read "${g.title}"`,
	ref: g.slug
});
export const courseStepFor = (c: Pick<PathCourse, 'slug' | 'title'>): NewStep => ({
	kind: 'course',
	title: `Pass the course "${c.title}"`,
	ref: c.slug
});
export const videoStepFor = (v: { href: string; title: string }): NewStep => ({
	kind: 'video',
	title: v.title ? `Watch "${v.title}"` : 'Watch the video',
	ref: v.href
});

/** The three ways to learn on the day, in the job's own words, and the level each one makes. */
export function sundaySteps(job: TrainingJob): (NewStep & { level: 'Learning' | 'Trained' })[] {
	const shoot = job === 'photo' || job === 'video';
	const words: Partial<Record<StepKind, string>> = {
		...(shoot
			? { shadow: `Shadow someone on a ${job} shoot`, alone: `Do a ${job} shoot on your own` }
			: {}),
		...Object.fromEntries(starterSteps(job).map((s) => [s.kind, s.title]))
	};
	return (['shadow', 'beside', 'alone'] as const).map((kind) => ({
		kind,
		title: words[kind] ?? '',
		ref: '',
		level: matrixAfterSignOff('', kind) === 'Trained' ? 'Trained' : 'Learning'
	}));
}

/** What a step opens, in a few words for its row; the name only when the step does not say it. */
export function stepOpens(
	s: PathStep,
	guides: readonly Pick<LessonGuide, 'slug' | 'title'>[],
	courses: readonly PathCourse[]
): string {
	const named = (what: string, title: string | undefined) =>
		title && !s.title.toLowerCase().includes(title.toLowerCase()) ? `${what}: ${title}` : what;
	if (s.kind === 'guide') return named('Guide', guides.find((g) => g.slug === s.ref)?.title);
	if (s.kind === 'course') return named('Course', courses.find((c) => c.slug === s.ref)?.title);
	if (s.kind === 'video') return s.ref && siteName(s.ref) ? `Video on ${siteName(s.ref)}` : 'Video';
	return 'A leader signs it off';
}

export type StepGap = 'none' | 'gone' | 'draft';

/** Why nobody could open what a step names; null when they can, or when it opens nothing. */
export function stepGap(
	s: PathStep,
	guides: readonly Pick<LessonGuide, 'slug' | 'stand'>[],
	courses: readonly PathCourse[]
): StepGap | null {
	if (s.kind !== 'guide' && s.kind !== 'course' && s.kind !== 'video') return null;
	if (!s.ref) return 'none';
	if (s.kind === 'video') return null;
	if (s.kind === 'course') {
		const c = courses.find((x) => x.slug === s.ref);
		return !c ? 'gone' : c.live ? null : 'draft';
	}
	const g = guides.find((x) => x.slug === s.ref);
	return !g ? 'gone' : g.stand === 'live' || g.stand === 'changes' ? null : 'draft';
}

export const GAP_WORDS: Record<StepGap, string> = {
	none: 'Opens nothing yet',
	gone: 'Not there any more',
	draft: 'Not published yet'
};

/**
 * Why a path cannot go live: the first step that names something a volunteer could not open. A step
 * that names nothing is fine, as a guide step then opens the job's own guides.
 */
export function pathBlocked(
	steps: readonly PathStep[],
	guides: readonly Pick<LessonGuide, 'slug' | 'title' | 'stand'>[],
	courses: readonly PathCourse[]
): string {
	for (const [i, s] of steps.entries()) {
		const gap = stepGap(s, guides, courses);
		if (!gap || gap === 'none') continue;
		const what = s.kind === 'course' ? 'course' : 'guide';
		if (gap === 'gone')
			return `Step ${i + 1} opens a ${what} that is not there any more. Pick another one.`;
		const title = (s.kind === 'course' ? courses : guides).find((x) => x.slug === s.ref)?.title;
		return `Step ${i + 1} opens "${title}", which is not published yet. Publish that ${what} first, or pick another one.`;
	}
	return '';
}
