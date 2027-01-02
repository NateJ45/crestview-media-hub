// The course editor's own copy of a lesson, and the way back to what is stored. Pure, like
// question-edit.ts, so "is anything unsaved?" compares like with like.
import type { CourseLesson } from '#lib/courses.js';
import { fromEditQuestion, toEditQuestions, type EditQuestion } from './question-edit.js';

export interface EditLesson {
	/** Made once and never changed: people's ticks point at it. */
	id: string;
	guide: string;
	minutes: string;
	links: { label: string; href: string }[];
	/** The check at the end of the lesson; null = none. An empty one counts as none. */
	check: EditQuestion[] | null;
}

export const toEditLessons = (raw: unknown): EditLesson[] =>
	(Array.isArray(raw) ? (raw as Partial<CourseLesson>[]) : []).map((l) => ({
		id: String(l.id ?? ''),
		guide: String(l.guide ?? ''),
		minutes: String(l.minutes ?? '5'),
		links: (l.links ?? []).map((k) => ({ label: k.label, href: k.href })),
		check: l.check ? toEditQuestions(l.check.questions) : null
	}));

export const fromEditLesson = (l: EditLesson) => ({
	id: l.id,
	guide: l.guide,
	minutes: Number(l.minutes),
	links: l.links,
	check: l.check?.length ? { questions: l.check.map(fromEditQuestion) } : undefined
});

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** A lesson row's quiet line: how long, how many links, whether it ends in a check. */
export const lessonFacts = (l: EditLesson) =>
	[
		`${Number(l.minutes) || 0} min`,
		l.links.length ? plural(l.links.length, 'link') : '',
		l.check?.length ? `Check of ${plural(l.check.length, 'question')}` : ''
	]
		.filter(Boolean)
		.join(' · ');
