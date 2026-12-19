import { describe, expect, it } from 'vitest';
import { countWords, hasBegun, isLate, settlesAt } from './order-late';

describe('when a change is late', () => {
	it('from 6pm the evening before, church time, for a Sunday and any other day', () => {
		expect(isLate('2026-12-06', new Date('2026-12-05T22:59:00Z'))).toBe(false);
		expect(isLate('2026-12-06', new Date('2026-12-05T23:00:00Z'))).toBe(true);
		expect(isLate('2026-12-06', new Date('2026-12-06T13:00:00Z'))).toBe(true);
		// Christmas Eve, a Thursday: from the Wednesday evening.
		expect(isLate('2026-12-24', new Date('2026-12-23T22:00:00Z'))).toBe(false);
		expect(isLate('2026-12-24', new Date('2026-12-23T23:30:00Z'))).toBe(true);
		expect(isLate('2026-12-24', new Date('2026-12-23T23:30:00Z'), 20)).toBe(false);
		// Summer time is the church's clock, not a fixed offset.
		expect(isLate('2026-07-05', new Date('2026-07-04T22:00:00Z'))).toBe(true);
	});

	it('knows when the service has begun', () => {
		expect(hasBegun('2026-12-06', 540, new Date('2026-12-06T13:30:00Z'))).toBe(false);
		expect(hasBegun('2026-12-06', 540, new Date('2026-12-06T14:05:00Z'))).toBe(true);
		expect(hasBegun('2026-12-24', null, new Date('2026-12-24T23:00:00Z'))).toBe(false);
	});

	it('waits a little after the last change, but never for ever', () => {
		const open = '2026-12-02T18:00:00.000Z';
		expect(settlesAt(open, new Date(open), false)).toBe('2026-12-02T18:10:00.000Z');
		expect(settlesAt(open, new Date('2026-12-02T18:25:00Z'), false)).toBe(
			'2026-12-02T18:30:00.000Z'
		);
		expect(settlesAt(open, new Date(open), true)).toBe('2026-12-02T18:03:00.000Z');
	});

	it('counts each item once', () => {
		const c = (id: string, kind: 'added' | 'moved' | 'changed') => ({ id, kind, words: 'x' });
		expect(
			countWords([c('a', 'added'), c('b', 'moved'), c('b', 'changed'), c('c', 'changed')])
		).toBe('1 added, 1 moved, 1 changed');
	});
});
