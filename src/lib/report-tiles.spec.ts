// The stats header on /admin/report: values, words, and the change on the period before.
import { describe, expect, it } from 'vitest';
import type { DailyStats } from '#lib/server/stats.js';
import {
	beforeWords,
	flowChange,
	reportTiles,
	snapshotChange,
	type TileInput
} from './report-tiles';

const TODAY = '2026-11-21';

function stats(day: string, over: Partial<DailyStats> = {}): DailyStats {
	return {
		v: 1,
		day,
		weeks8: { needed: 50, filled: 45, open: 5, rate: 90 },
		nextDay: { date: '2026-11-22', needed: 6, filled: 6, open: 0, rate: 100 },
		people: {
			onRota: 14,
			trainedAny: 11,
			trained: { sound: 6, pp: 7, stream: 4, cam: 3 },
			learning: { sound: 1, pp: 0, stream: 1, cam: 2 }
		},
		signIns: { ever: 12, last30: 9 },
		confirmations: {
			date: '2026-11-22',
			confirmed: 4,
			notYet: 1,
			cant: 1,
			madeToday: { app: 2, link: 0 }
		},
		enquiries: { waiting: 1, last30: 2, total: 5 },
		swaps: { last30: 3 },
		checklist: { date: '2026-11-15', withJob: 6, ticked: 4 },
		...over
	};
}
const pair = (now: number, before: number) => ({ now, before });
const by = (n: number, b: number) => ({ 30: pair(n, b), 90: pair(n, b), 365: pair(n, b) });

function input(over: Partial<TileInput> = {}): TileInput {
	const old = stats('2026-10-22', { weeks8: { needed: 50, filled: 42, open: 8, rate: 84 } });
	return {
		view: 'trends',
		days: 30,
		today: TODAY,
		current: stats(TODAY),
		rows: [old, stats(TODAY)],
		since: '2026-01-01',
		enquiries: by(5, 2),
		declines: by(4, 6),
		asks: by(3, 3),
		fills: by(2, 0),
		usage: [],
		helpful: [],
		guides: [],
		...over
	};
}

describe('change words', () => {
	it('names the period before in words', () => {
		expect(beforeWords(30)).toBe('the 30 days before');
		expect(beforeWords(365)).toBe('the year before');
	});

	it('says up, down or no change, with a unit that agrees', () => {
		expect(flowChange(pair(5, 2), 30, true, ['enquiry', 'enquiries'])).toBe(
			'up 3 enquiries since the 30 days before'
		);
		expect(flowChange(pair(1, 2), 90, true, ['enquiry', 'enquiries'])).toBe(
			'down 1 enquiry since the 90 days before'
		);
		expect(flowChange(pair(2, 2), 30, true)).toBe('no change since the 30 days before');
	});

	it('gives nothing to compare without the earlier history', () => {
		expect(flowChange(pair(5, 0), 30, false)).toBe('');
		expect(flowChange(null, 30, true)).toBe('');
	});

	it('compares a reading with the stored day a period ago, or the earliest day in the period', () => {
		const rows = [stats('2026-10-20', { weeks8: { needed: 50, filled: 40, open: 10, rate: 80 } })];
		const pick = (s: DailyStats) => s.weeks8.rate;
		expect(snapshotChange(rows, TODAY, 30, 90, pick, ['point', 'points'])).toBe(
			'up 10 points since 30 days ago'
		);
		const young = [stats('2026-11-10', { weeks8: { needed: 50, filled: 40, open: 10, rate: 80 } })];
		expect(snapshotChange(young, TODAY, 30, 90, pick, ['point', 'points'])).toBe(
			'up 10 points since November 10'
		);
		expect(snapshotChange([], TODAY, 30, 90, pick)).toBe('');
		expect(snapshotChange(rows, TODAY, 30, null, pick)).toBe('');
	});
});

describe('the tiles', () => {
	it('shows at most three tiles, each with a label, a value and words', () => {
		for (const view of ['trends', 'cover', 'numbers', 'hub'] as const) {
			const tiles = reportTiles(input({ view }));
			expect(tiles.length).toBeGreaterThan(0);
			expect(tiles.length).toBeLessThanOrEqual(3);
			for (const t of tiles) {
				expect(t.label).toBeTruthy();
				expect(t.hint).not.toMatch(/[—↑↓]/);
			}
		}
	});

	it('trends: jobs filled and open slots follow the period switch', () => {
		const [filled, open] = reportTiles(input());
		expect(filled).toMatchObject({ label: 'Jobs filled', value: '90%' });
		expect(filled.hint).toBe('up 6 points since 30 days ago');
		expect(open.hint).toBe('down 3 since 30 days ago');
	});

	it('cover: counts for the period against the one before it', () => {
		const t = reportTiles(input({ view: 'cover' }));
		expect(t.map((x) => [x.label, x.value, x.hint])).toEqual([
			["Can't make it", 4, 'down 2 since the 30 days before'],
			['Asks sent', 3, 'no change since the 30 days before'],
			['Filled by an ask', 2, 'up 2 since the 30 days before']
		]);
	});

	it('numbers: enquiries use the period before', () => {
		const t = reportTiles(input({ view: 'numbers' }));
		expect(t[2]).toMatchObject({
			label: 'Try a Sunday enquiries',
			value: 5,
			hint: 'up 3 enquiries since the 30 days before'
		});
	});

	it('hub: opens and answers, summed for each period', () => {
		const usage = [
			{ day: '2026-11-15', counts: { 'order.view': 7 } },
			{ day: '2026-10-10', counts: { 'order.view': 4 } }
		];
		const helpful = [
			{ day: '2026-11-15', pageId: 'g1', yes: 2, no: 1 },
			{ day: '2026-10-10', pageId: 'g1', yes: 0, no: 0 }
		];
		const t = reportTiles(
			input({ view: 'hub', usage, helpful, guides: [{ id: 'g1', title: 'Guide', slug: 'g' }] })
		);
		expect(t[0]).toMatchObject({ value: 7, hint: 'up 3 since the 30 days before' });
		expect(t[1]).toMatchObject({ value: 3, hint: 'up 3 since the 30 days before' });
	});

	it('does not compare with a period the counting never reached', () => {
		const t = reportTiles(input({ view: 'cover', since: '2026-11-01' }));
		expect(t[0].hint).toBe('Told the hub');
	});

	it('shows the none-yet words when there is no rate', () => {
		const t = reportTiles(
			input({ current: stats(TODAY, { weeks8: { needed: 0, filled: 0, open: 0, rate: null } }) })
		);
		expect(t[0].value).toBe('None yet');
	});
});
