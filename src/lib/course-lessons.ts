// Naming and finding a lesson in the course editor (docs/DESIGN.md "Course editor"). Pure: the
// sheet uses it while somebody types, the server when the lesson is made.

import { lessonSlug } from './courses.js';

/** Where the page behind a lesson stands, for the person putting the course together. */
export type LessonStand = 'live' | 'changes' | 'draft' | 'empty';

/** A guide the editor may use as a lesson. */
export interface LessonGuide {
	id: string;
	slug: string;
	title: string;
	/** The shelf it sits on, an area id ("sound"); `course` for a lesson's own page. */
	area: string;
	stand: LessonStand;
}

/** The page a lesson reads from, as the lesson page looks it up: the guide it names, else its own. */
export function pageOf<T extends { slug: string }>(
	guides: readonly T[],
	course: string,
	lesson: { id: string; guide: string }
): T | null {
	const own = lessonSlug(course, lesson.id);
	return guides.find((g) => g.slug === lesson.guide) ?? guides.find((g) => g.slug === own) ?? null;
}

/**
 * What a course still needs before volunteers may have it, in words; '' when nothing. One that is
 * live already is never held back for its exam.
 */
export function courseNeeds(
	meta: { lessons: readonly unknown[]; quiz: { questions: readonly unknown[] } },
	live: boolean
): string {
	if (!meta.lessons.length) return 'It has no lessons yet.';
	if (!live && !meta.quiz.questions.length) return 'Its exam has no questions yet.';
	return '';
}

/** A page that only holds lessons ("Course lessons", a course's own page): nothing to read on it. */
export const isShelf = (g: Pick<LessonGuide, 'slug' | 'area'>): boolean =>
	g.area === 'course' && g.slug.split('/').length < 3;

/** Room for "-12" after it: a lesson's id is 40 letters at most. */
const LONGEST = 36;

/**
 * A lesson's permanent id from the words it was named with: "Turn the desk on" is
 * `turn-the-desk-on`. Never `quiz` (the exam's own address) and never one already taken.
 */
export function lessonIdFrom(words: string, taken: ReadonlySet<string>): string {
	let base = words
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	// Too long: end on a whole word when there is one to end on.
	if (base.length > LONGEST)
		base = base
			.slice(0, LONGEST + 1)
			.replace(/-[^-]*$/, '')
			.slice(0, LONGEST);
	base ||= 'lesson';
	const free = (id: string) => id !== 'quiz' && !taken.has(id);
	let id = base;
	for (let n = 2; !free(id); n++) id = `${base}-${n}`;
	return id;
}

/** Words too small to say what a guide is about. */
const SMALL = new Set(
	'a an and are at be do for from how in into is it of on or our the then this to up use we what when with you your'.split(
		' '
	)
);

/**
 * The guides whose titles share words with what was typed, the closest first. With nothing typed
 * yet, all of them in their own order.
 */
export function guidesLike<T extends { title: string }>(guides: readonly T[], typed: string): T[] {
	const words = (typed.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !SMALL.has(w));
	if (!words.length) return [...guides];
	return guides
		.map((g, i) => {
			const title = g.title.toLowerCase();
			return { g, i, n: words.filter((w) => title.includes(w)).length };
		})
		.filter((x) => x.n > 0)
		.sort((a, b) => b.n - a.n || a.i - b.i)
		.map((x) => x.g);
}
