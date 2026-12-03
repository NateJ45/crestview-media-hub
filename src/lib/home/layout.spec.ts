import { describe, expect, it } from 'vitest';
import { cellsFor } from './layout.js';
import type { HomeModule, ModuleId } from './types.js';

const mods = (ids: ModuleId[]) => ids.map((id) => ({ id, view: {} }) as unknown as HomeModule);
const rows = (placed: { d: number }[]) => {
	const out: number[][] = [[]];
	let sum = 0;
	for (const c of placed) {
		if (sum + c.d > 12) {
			out.push([]);
			sum = 0;
		}
		out[out.length - 1].push(c.d);
		sum += c.d;
	}
	return out;
};

describe('home layout', () => {
	const all: ModuleId[] = [
		'greeting',
		'next',
		'new-since',
		'team-week',
		'help',
		'together',
		'set-up'
	];

	it('gives the greeting no cell: it is the page header', () => {
		expect(cellsFor(mods(['greeting']), { hasLater: true, hasNeeds: false })).toEqual([]);
	});

	it('fills every row to 12 columns at 1280 and never leaves a hole', () => {
		for (const hasLater of [true, false])
			for (const hasNeeds of [true, false])
				for (const drop of [null, 'new-since', 'team-week', 'together', 'set-up'] as const) {
					const ids = all.filter((x) => x !== drop);
					const placed = cellsFor(mods(ids), { hasLater, hasNeeds });
					for (const r of rows(placed)) expect(r.reduce((a, b) => a + b, 0)).toBe(12);
				}
	});

	it('pairs the ticket with the later Sundays, and the AV rows balance 7/5, 5/7, then strips at 12', () => {
		const placed = cellsFor(mods(all), { hasLater: true, hasNeeds: false });
		expect(placed.map((c) => `${c.key}:${c.d}`)).toEqual([
			'ticket:7',
			'later:5',
			'new-since:5',
			'team-week:7',
			'help:12',
			'together:12',
			'set-up:12'
		]);
	});

	it('keeps the order modulesFor gave (no reordering)', () => {
		const placed = cellsFor(mods(['next', 'together', 'new-since']), {
			hasLater: false,
			hasNeeds: true
		});
		expect(placed.map((c) => c.key)).toEqual(['ticket', 'needs', 'together', 'new-since']);
	});

	it('puts the later cards in the ticket cell when there is nothing to pair', () => {
		const placed = cellsFor(mods(['next']), { hasLater: false, hasNeeds: false });
		expect(placed).toMatchObject([{ key: 'ticket', d: 12, t: 12 }]);
	});

	it('two across at tablet width, stretched when alone', () => {
		const placed = cellsFor(mods(['new-since', 'team-week', 'set-up']), {
			hasLater: false,
			hasNeeds: false
		});
		expect(placed.map((c) => c.t)).toEqual([6, 6, 12]);
	});
});
