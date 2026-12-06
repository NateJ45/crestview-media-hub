import { describe, expect, it } from 'vitest';
import { courseProgress } from './courses.js';
import { cellFor, coursesPassed, gridTotals, passedBy, shortDay } from './courses-grid.js';

const meta = {
	lessons: [
		{ id: 'a', guide: 'learn/x/a', minutes: 5, links: [] },
		{ id: 'b', guide: 'learn/x/b', minutes: 5, links: [] },
		{ id: 'c', guide: 'learn/x/c', minutes: 5, links: [] }
	]
};

describe('courses grid words', () => {
	it('says where each person is, in words', () => {
		expect(cellFor(courseProgress(meta, [], [])).words).toBe('Not started');
		expect(cellFor(courseProgress(meta, ['a'], [])).words).toBe('1 of 3');
		expect(cellFor(courseProgress(meta, ['a', 'b', 'c'], [])).words).toBe('Exam to take');
		const passed = cellFor(
			courseProgress(
				meta,
				['a', 'b', 'c'],
				[{ score: 90, passed: true, at: '2026-11-12T09:00:00Z' }]
			)
		);
		expect(passed).toEqual({ words: 'Passed 12 Nov', tone: 'ok' });
	});

	it('formats a day and survives a bad date', () => {
		expect(shortDay('2026-01-03T23:59:00Z')).toBe('3 Jan');
		expect(shortDay('nope')).toBe('');
	});

	it('totals passes per course and per person', () => {
		const pass = courseProgress(
			meta,
			['a', 'b', 'c'],
			[{ score: 100, passed: true, at: '2026-11-12T09:00:00Z' }]
		);
		const none = courseProgress(meta, [], []);
		const t = gridTotals(
			['x', 'y'],
			[
				{ person: 'Sam', progress: { x: pass, y: none } },
				{ person: 'Pat', progress: { x: pass, y: pass } },
				{ person: 'Jordan', progress: { x: none, y: none } }
			]
		);
		expect(t.perCourse).toEqual({ x: 2, y: 1 });
		expect(t.perPerson).toEqual({ Sam: 1, Pat: 2, Jordan: 0 });
		expect(passedBy(2, 3)).toBe('Passed by 2 of 3');
		expect(coursesPassed(1, 1)).toBe('1 of 1 course passed');
	});
});
