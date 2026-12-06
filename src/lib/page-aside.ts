// What the page aside (ui/PageAside) says on each page, as pure functions so the words and the
// numbers are tested (page-aside.spec.ts) and the pages stay short. Nothing here reads a table:
// each takes what the page already loaded, so an aside can never show more than its page.
import type { DocHeading } from '#lib/editor/types.js';
import {
	STEP_INFO,
	leaderWords,
	type LeaderWords,
	type PathStep,
	type StepKind
} from '#lib/training-paths.js';

/** One word per kind of step, for the path track's labels. */
export const STEP_SHORT: Record<StepKind, string> = {
	guide: 'Guide',
	video: 'Video',
	course: 'Course',
	shadow: 'Shadow',
	beside: 'Beside',
	alone: 'Alone'
};

/** The "On this page" list: h2 and h3 headings with text, in reading order. */
export function contentsOf(headings: readonly DocHeading[]): DocHeading[] {
	const seen = new Set<string>();
	return headings.filter((h) => {
		if (h.level > 3 || !h.text.trim() || seen.has(h.id)) return false;
		seen.add(h.id);
		return true;
	});
}

/** A contents list is worth drawing from two headings up; one heading is just the title. */
export const worthContents = (headings: readonly DocHeading[]) => contentsOf(headings).length >= 2;

export interface PathNeeds {
	done: number;
	left: number;
	total: number;
	/** Steps still to do, by who finishes them. */
	self: number;
	auto: number;
	coordinator: number;
	/** The first step not done, or null when the path is finished. */
	next: PathStep | null;
	/** Course slugs the path points at, in step order, once each. */
	courses: string[];
	/** One calm sentence on who signs off, "" when no Sunday step is left. */
	signOff: string;
}

/**
 * Steps done and left on a job path, who finishes the rest (you tick guides and videos, a course
 * ticks itself on a pass, a coordinator signs off the Sundays) and the courses it points at.
 */
export function pathNeeds(
	steps: readonly (PathStep & { mark?: unknown })[],
	leaders: LeaderWords = leaderWords([])
): PathNeeds {
	const open = steps.filter((s) => !s.mark);
	const count = (who: 'self' | 'auto' | 'coordinator') =>
		open.filter((s) => STEP_INFO[s.kind].who === who).length;
	const coordinator = count('coordinator');
	return {
		done: steps.length - open.length,
		left: open.length,
		total: steps.length,
		self: count('self'),
		auto: count('auto'),
		coordinator,
		next: open[0] ?? null,
		courses: [...new Set(steps.filter((s) => s.kind === 'course' && s.ref).map((s) => s.ref))],
		signOff: coordinator
			? `${leaders.names} ${leaders.one ? 'signs' : 'sign'} off the ${coordinator === 1 ? 'Sunday step' : `${coordinator} Sunday steps`} once you have done ${coordinator === 1 ? 'it' : 'each one'}.`
			: ''
	};
}

/** "3 steps left", "1 step left", "All done". */
export const stepsLeftWords = (left: number) =>
	left === 0 ? 'All done' : `${left} ${left === 1 ? 'step' : 'steps'} left`;

/** The checklist ring on This Sunday: ticked of total, or null when the checklists have no steps. */
export function checklistRing(
	ready: { checklistDone: number; checklistSteps: number } | null | undefined
): { value: number; max: number } | null {
	if (!ready || ready.checklistSteps <= 0) return null;
	return { value: Math.min(ready.checklistDone, ready.checklistSteps), max: ready.checklistSteps };
}

/**
 * Where you are in a course, for a lesson's aside: the ring's numbers, the lessons left in
 * words and what comes next (the next lesson, else the quiz once every lesson is done).
 */
export function lessonAside(input: { n: number; of: number; done: number; hasNext: boolean }): {
	value: number;
	max: number;
	where: string;
	next: 'lesson' | 'quiz' | null;
} {
	const left = Math.max(0, input.of - input.done);
	return {
		value: Math.min(input.done, input.of),
		max: input.of,
		where: `Lesson ${input.n} of ${input.of}`,
		next: input.hasNext ? 'lesson' : left === 0 || input.n === input.of ? 'quiz' : null
	};
}
