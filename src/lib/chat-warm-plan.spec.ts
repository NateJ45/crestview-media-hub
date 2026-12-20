// Which rooms the tab gets ready ahead. Placeholder rooms only.
import { describe, expect, it } from 'vitest';
import { MAX_ROOMS, WARM_ALL, WARM_FEW, warmDelay, warmPlan } from './chat-instant';

const list = Array.from({ length: 50 }, (_, i) => ({ id: `room:${i}`, unread: i === 30 ? 2 : 0 }));

describe('which rooms are got ready', () => {
	it('a full pass takes every room it can hold, new ones first, never the one on screen', () => {
		const want = warmPlan({ rooms: list, here: 'room:0', warmedAt: new Map(), full: true });
		expect(want[0]).toBe('room:30');
		expect(want).not.toContain('room:0');
		expect(want).toHaveLength(WARM_ALL);
		// The open room and a few visited ones keep their place in the memory.
		expect(WARM_ALL).toBeLessThan(MAX_ROOMS);
		expect(new Set(want).size).toBe(want.length);
	});

	it('then the rooms spoken in last', () => {
		const rooms = [
			{ id: 'quiet', unread: 0, lastAt: null },
			{ id: 'old', unread: 0, lastAt: '2026-12-01T10:00:00Z' },
			{ id: 'busy', unread: 0, lastAt: '2026-12-19T10:00:00Z' },
			{ id: 'new', unread: 1, lastAt: '2026-12-10T10:00:00Z' }
		];
		expect(warmPlan({ rooms, here: null, warmedAt: new Map(), full: true })).toEqual([
			'new',
			'busy',
			'old',
			'quiet'
		]);
	});

	it('asks for the first dozen soon and spreads out the rest', () => {
		expect([0, 1, 12, 13, 14].map(warmDelay)).toEqual([0, 250, 3000, 4200, 5400]);
	});

	it('takes a short list whole', () => {
		const few = list.slice(0, 5);
		expect(warmPlan({ rooms: few, here: 'room:2', warmedAt: new Map(), full: true })).toEqual([
			'room:0',
			'room:1',
			'room:3',
			'room:4'
		]);
	});

	it('between passes only a room whose unread count changed', () => {
		const warmedAt = new Map([['room:30', 2]]);
		expect(warmPlan({ rooms: list, here: null, warmedAt, full: false })).toEqual([]);
		warmedAt.set('room:30', 1);
		expect(warmPlan({ rooms: list, here: null, warmedAt, full: false })).toEqual(['room:30']);
	});

	it('a connection that asks to save data gets only a few', () => {
		const want = warmPlan({ rooms: list, here: null, warmedAt: new Map(), full: true, few: true });
		expect(want).toHaveLength(WARM_FEW);
	});
});
