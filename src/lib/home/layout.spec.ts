import { describe, expect, it } from 'vitest';
import { cellsFor } from './layout.js';
import type { HomeModule, ModuleId } from './types.js';

const mods = (ids: ModuleId[]) => ids.map((id) => ({ id, view: {} }) as unknown as HomeModule);
const rows = (placed: { d: number; tucked?: boolean }[]) => {
	const out: number[][] = [[]];
	let sum = 0;
	for (const c of placed) {
		if (c.tucked) continue; // it sits under the card above it, in that card's column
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

	it('tucks the short cards under the one beside a tall reading, and no more than it has room for', () => {
		const ids: ModuleId[] = ['next', 'resume', 'faith', 'chat', 'help', 'set-up'];
		const at = (faithParts: number) =>
			cellsFor(mods(ids), { hasLater: true, hasNeeds: false, faithParts }).map(
				(c) => `${c.key}:${c.d}${c.tucked ? ':tucked' : ''}${c.rows > 1 ? `:rows${c.rows}` : ''}`
			);
		expect(at(3)).toEqual([
			'ticket:7',
			'later:5',
			'resume:5',
			'faith:7:rows3',
			'chat:5:tucked',
			'help:5:tucked',
			'set-up:12'
		]);
		expect(at(2)).toEqual([
			'ticket:7',
			'later:5',
			'resume:5',
			'faith:7:rows2',
			'chat:5:tucked',
			'help:12',
			'set-up:12'
		]);
		// The short card before the reading heads one column with the tucked cards under it.
		const heads = cellsFor(mods(ids), { hasLater: true, hasNeeds: false, faithParts: 3 })
			.filter((c) => c.stack > 0)
			.map((c) => `${c.key}:${c.stack}`);
		expect(heads).toEqual(['resume:2']);
		// A one-part reading is a short card itself: nothing tucks, as before.
		expect(at(1)).toEqual([
			'ticket:7',
			'later:5',
			'resume:5',
			'faith:7',
			'chat:5',
			'help:7',
			'set-up:12'
		]);
		expect(at(0)).toEqual(at(1));
	});

	it('never tucks when the reading has no short card beside it, and keeps the order', () => {
		const placed = cellsFor(mods(['next', 'faith', 'chat', 'help']), {
			hasLater: false,
			hasNeeds: false,
			faithParts: 4
		});
		expect(placed.map((c) => c.key)).toEqual(['ticket', 'faith', 'chat', 'help']);
		expect(placed.some((c) => c.tucked)).toBe(false);
		// The tablet widths never change with tucking.
		const a = cellsFor(mods(['resume', 'faith', 'chat']), { hasLater: false, hasNeeds: false });
		const b = cellsFor(mods(['resume', 'faith', 'chat']), {
			hasLater: false,
			hasNeeds: false,
			faithParts: 3
		});
		expect(b.map((c) => c.t)).toEqual(a.map((c) => c.t));
	});

	it('two across at tablet width, stretched when alone', () => {
		const placed = cellsFor(mods(['new-since', 'team-week', 'set-up']), {
			hasLater: false,
			hasNeeds: false
		});
		expect(placed.map((c) => c.t)).toEqual([6, 6, 12]);
	});
});
