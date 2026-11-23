// The coordinators' "who knows what" grid for courses: the words in each cell and the totals.
// Pure, so the page and the tests share it. Words always sit beside colour (the tone).
import type { CourseProgress } from './courses.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "12 Nov" from an ISO timestamp (UTC date, so the words do not shift between readers). */
export function shortDay(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export interface GridCell {
	words: string;
	tone: 'ok' | 'info' | 'neutral';
}

/** One person's state in one course, in words. */
export function cellFor(p: CourseProgress): GridCell {
	if (p.state === 'passed') {
		const day = p.passedAt ? shortDay(p.passedAt) : '';
		return { words: day ? `Passed ${day}` : 'Passed', tone: 'ok' };
	}
	if (p.state === 'lessons-done') return { words: 'Quiz to take', tone: 'info' };
	if (p.state === 'started') return { words: `${p.done} of ${p.total}`, tone: 'neutral' };
	return { words: 'Not started', tone: 'neutral' };
}

/** "Passed by 4 of 10". */
export const passedBy = (passed: number, people: number) => `Passed by ${passed} of ${people}`;

/** "2 of 3 courses passed". */
export const coursesPassed = (passed: number, courses: number) =>
	`${passed} of ${courses} ${courses === 1 ? 'course' : 'courses'} passed`;

/** How many people have passed each course, and how many courses each person has passed. */
export function gridTotals(
	slugs: string[],
	rows: { person: string; progress: Record<string, CourseProgress> }[]
) {
	const perCourse: Record<string, number> = Object.fromEntries(slugs.map((s) => [s, 0]));
	const perPerson: Record<string, number> = {};
	for (const r of rows) {
		perPerson[r.person] = 0;
		for (const s of slugs) {
			if (r.progress[s]?.passed) {
				perCourse[s]++;
				perPerson[r.person]++;
			}
		}
	}
	return { perCourse, perPerson };
}
