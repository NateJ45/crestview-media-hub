import { describe, expect, it } from 'vitest';
import { awayMonth } from './whos-away.js';

describe('awayMonth', () => {
	it('puts Sundays down and names across, most away first, one line a date', () => {
		const m = awayMonth([
			{ date: '2026-12-20', away: ['Sam'] },
			{ date: '2026-12-13', away: ['Jordan', 'Sam'] },
			{ date: '2026-12-24', away: ['Pat'] },
			{ date: '2026-12-24', away: ['Sam', ' '] }
		]);
		expect(m.people).toEqual(['Sam', 'Jordan', 'Pat']);
		expect(m.days).toEqual([
			{ date: '2026-12-13', away: ['Sam', 'Jordan'] },
			{ date: '2026-12-20', away: ['Sam'] },
			{ date: '2026-12-24', away: ['Sam', 'Pat'] }
		]);
	});

	it('keeps a Sunday with nobody away', () => {
		expect(awayMonth([{ date: '2026-12-13', away: [] }])).toEqual({
			people: [],
			days: [{ date: '2026-12-13', away: [] }]
		});
	});
});
