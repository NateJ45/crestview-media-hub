import { describe, expect, it } from 'vitest';
import { emptyDayHint, groupByDay, nextEmptyDay, weekdayName } from './social-day.js';

const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'];

describe('social day view', () => {
	it('groups by day, keeps empty days and puts Any day last', () => {
		const posts = [{ day: '2026-12-08' }, { day: null }, { day: '2026-12-08' }];
		const g = groupByDay(days, posts);
		expect(g.map((x) => x.posts.length)).toEqual([0, 2, 0, 0, 1]);
		expect(g.at(-1)?.day).toBe('');
	});
	it('has no Any day group when every post has a day', () => {
		expect(groupByDay(days, [{ day: '2026-12-07' }])).toHaveLength(4);
	});
	it('suggests the first empty day, not before today', () => {
		const posts = [{ day: '2026-12-09' }];
		expect(nextEmptyDay(days, posts, '2026-12-08')).toBe('2026-12-08');
		expect(nextEmptyDay(days, [{ day: '2026-12-08' }], '2026-12-08')).toBe('2026-12-09');
		expect(nextEmptyDay(days, [{ day: '2026-12-09' }], '2026-12-01')).toBe('2026-12-07');
	});
	it('falls back to an earlier empty day, then to Any day', () => {
		expect(nextEmptyDay(days, [{ day: '2026-12-09' }, { day: '2026-12-10' }], '2026-12-09')).toBe(
			'2026-12-07'
		);
		expect(
			nextEmptyDay(
				days,
				days.map((day) => ({ day })),
				'2026-12-07'
			)
		).toBe('');
	});
	it('says why in words', () => {
		expect(weekdayName('2026-12-09')).toBe('Wednesday');
		expect(emptyDayHint('2026-12-09')).toBe('Wednesday has nothing yet.');
		expect(emptyDayHint('')).toBe('');
	});
});
