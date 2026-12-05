import { describe, expect, it } from 'vitest';
import { storyOf, storyRange } from './story.js';
import type { YearDay } from './my-year.js';

const day = (date: string, state: YearDay['state'], job?: YearDay['job']): YearDay => ({
	date,
	state,
	job
});
const days: YearDay[] = [
	day('2026-10-04', 'served', 'sound'),
	day('2026-11-01', 'served', 'sound'),
	day('2026-11-08', 'served', 'cam'),
	day('2026-11-22', 'served', 'sound'),
	day('2026-12-06', 'served', 'pp'),
	day('2026-12-13', 'ahead', 'sound'),
	day('2026-12-20', 'away')
];

describe('storyRange', () => {
	it('is the month unless it asks for the year', () => {
		expect(storyRange('year')).toBe('year');
		expect(storyRange('x')).toBe('month');
		expect(storyRange(null)).toBe('month');
	});
});

describe('storyOf', () => {
	it('tells the month from the person’s own days', () => {
		const s = storyOf(days, 'month', '2026-12-08');
		expect(s.label).toBe('December');
		expect(s.served).toBe(1);
		expect(s.lines[0]).toBe('You served on 1 Sunday this month.');
		expect(s.lines.at(-1)).toBe('1 more Sunday is on the rota ahead.');
	});
	it('tells the year with jobs most-first and a fullest month', () => {
		const s = storyOf(days, 'year', '2026-12-08');
		expect(s.served).toBe(5);
		expect(s.jobs[0]).toMatchObject({ job: 'sound', count: 3 });
		expect(s.lines).toContain(
			'You ran Sound 3 times, Camera once and Slides once.'.replace('Slides', s.jobs[2].word)
		);
		expect(s.busiest).toEqual({ name: 'November', count: 3 });
	});
	it('is kind about an empty month and never says missed', () => {
		const s = storyOf(days, 'month', '2027-02-08');
		expect(s.served).toBe(0);
		expect(s.lines.join(' ')).not.toMatch(/miss|only|lost|streak/i);
		expect(s.lines[0]).toContain('year view');
	});
});
