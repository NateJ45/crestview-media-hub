// The report's pure parts: period maths, change words, the leadership sentences, the
// chart series and the CSV.
import { describe, expect, it } from 'vitest';
import type { DailyStats } from '#lib/server/stats.js';
import {
	CSV_COLUMNS,
	baseline,
	changeWords,
	confirmationsBySunday,
	countingSince,
	csvRow,
	headlines,
	inPeriod,
	periodStart,
	reportSentences,
	shiftDay,
	thin,
	toCsv
} from './report';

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

describe('period maths', () => {
	it('counts back whole days across month and year ends', () => {
		expect(shiftDay('2026-11-21', -30)).toBe('2026-10-22');
		expect(shiftDay('2027-01-05', -10)).toBe('2026-12-26');
		expect(periodStart('2026-11-21', 90)).toBe('2026-08-23');
		expect(periodStart('2026-11-21', 365)).toBe('2025-11-21');
	});

	it('keeps only rows inside the period', () => {
		const rows = ['2026-09-01', '2026-10-22', '2026-11-10', '2026-11-21'].map((d) => stats(d));
		expect(inPeriod(rows, '2026-11-21', 30).map((r) => r.day)).toEqual([
			'2026-10-22',
			'2026-11-10',
			'2026-11-21'
		]);
	});

	it('baseline is the earliest stored day in the period, never today', () => {
		const rows = ['2026-09-01', '2026-10-25', '2026-11-21'].map((d) => stats(d));
		expect(baseline(rows, '2026-11-21', 30)!.day).toBe('2026-10-25');
		expect(baseline(rows, '2026-11-21', 365)!.day).toBe('2026-09-01');
		expect(baseline([stats('2026-11-21')], '2026-11-21', 30)).toBeNull();
		expect(baseline([], '2026-11-21', 30)).toBeNull();
		expect(countingSince(rows)).toBe('2026-09-01');
		expect(countingSince([])).toBeNull();
	});
});

describe('change words', () => {
	it('says up, down or no change since the date, with units where given', () => {
		expect(changeWords(3, '2026-10-21')).toBe('up 3 since October 21');
		expect(changeWords(-2, '2026-10-21')).toBe('down 2 since October 21');
		expect(changeWords(0, '2026-10-21')).toBe('no change since October 21');
		expect(changeWords(1, '2026-10-21', ['point', 'points'])).toBe('up 1 point since October 21');
		expect(changeWords(-4, '2026-10-21', ['point', 'points'])).toBe(
			'down 4 points since October 21'
		);
		expect(changeWords(null, '2026-10-21')).toBe('');
		expect(changeWords(2, null)).toBe('');
	});

	it('headlines compare today with the period start', () => {
		const base = stats('2026-10-21', {
			weeks8: { needed: 50, filled: 40, open: 10, rate: 80 },
			people: { ...stats('x').people, onRota: 11 }
		});
		const h = headlines(stats('2026-11-21'), base);
		expect(h.map((x) => x.value)).toEqual(['90%', '5', '14', '11', '9']);
		expect(h[0].change).toBe('up 10 points since October 21');
		expect(h[1].change).toBe('down 5 since October 21');
		expect(h[2].change).toBe('up 3 since October 21');
		expect(h[3].change).toBe('no change since October 21');
	});

	it('headlines have no change words without history, and say None yet with no jobs', () => {
		const none = stats('2026-11-21', { weeks8: { needed: 0, filled: 0, open: 0, rate: null } });
		const h = headlines(none, null);
		expect(h[0].value).toBe('None yet');
		expect(h.every((x) => x.change === '')).toBe(true);
	});
});

describe('reportSentences', () => {
	it('writes the plain sentences the numbers support', () => {
		expect(reportSentences(stats('2026-11-21'))).toEqual([
			'Nine in ten jobs over the next eight weeks have someone on them.',
			'Five jobs still need someone.',
			'Fourteen people are on the schedule, and eleven people are trained on at least one job.',
			'Nine people signed in to the hub in the last 30 days.'
		]);
	});

	it('hedges a rate that is near, not on, a tenth, and gives counts when far from one', () => {
		const near = stats('d', { weeks8: { needed: 52, filled: 47, open: 5, rate: 90 } });
		expect(reportSentences(near)[0]).toMatch(/^Nine in ten/);
		const close = stats('d', { weeks8: { needed: 100, filled: 88, open: 12, rate: 88 } });
		expect(reportSentences(close)[0]).toMatch(/^About nine in ten/);
		const far = stats('d', { weeks8: { needed: 52, filled: 34, open: 18, rate: 65 } });
		expect(reportSentences(far)[0]).toBe(
			'34 of 52 jobs over the next eight weeks have someone on them.'
		);
		expect(reportSentences(far)[1]).toBe('Eighteen jobs still need someone.');
	});

	it('handles one open job, none open, and nothing to say', () => {
		const one = stats('d', { weeks8: { needed: 40, filled: 39, open: 1, rate: 98 } });
		expect(reportSentences(one)[1]).toBe('One job still needs someone.');
		const full = stats('d', { weeks8: { needed: 40, filled: 40, open: 0, rate: 100 } });
		const f = reportSentences(full);
		expect(f[0]).toBe('Every job over the next eight weeks has someone on it.');
		expect(f.some((s) => /still need/.test(s))).toBe(false);
		const empty = stats('d', {
			weeks8: { needed: 0, filled: 0, open: 0, rate: null },
			people: { ...stats('x').people, onRota: 0 },
			signIns: { ever: 0, last30: 0 }
		});
		expect(reportSentences(empty)).toEqual([]);
	});
});

describe('series', () => {
	it('confirmationsBySunday keeps the last figures on or before each Sunday', () => {
		const conf = (day: string, date: string, confirmed: number) =>
			stats(day, { confirmations: { ...stats('x').confirmations, date, confirmed } });
		const rows = [
			conf('2026-11-20', '2026-11-22', 3),
			conf('2026-11-22', '2026-11-22', 5),
			conf('2026-11-23', '2026-11-29', 1), // the 22nd's figures stop on the 22nd
			conf('2026-11-24', '2026-11-29', 2)
		];
		expect(confirmationsBySunday(rows).map((r) => [r.date, r.confirmed])).toEqual([
			['2026-11-22', 5],
			['2026-11-29', 2]
		]);
		expect(confirmationsBySunday(rows, 1).map((r) => r.date)).toEqual(['2026-11-29']);
	});

	it('thin keeps the first and last and at most max points', () => {
		const days = Array.from({ length: 120 }, (_, i) => i);
		const t = thin(days, 14);
		expect(t).toHaveLength(14);
		expect(t[0]).toBe(0);
		expect(t.at(-1)).toBe(119);
		expect(thin([1, 2, 3], 14)).toEqual([1, 2, 3]);
	});
});

describe('CSV', () => {
	it('has a header and one row per day, every row as wide as the header', () => {
		const csv = toCsv([stats('2026-11-20'), stats('2026-11-21')]);
		const lines = csv.trimEnd().split('\r\n');
		expect(lines).toHaveLength(3);
		expect(lines[0].split(',')).toEqual([...CSV_COLUMNS]);
		for (const l of lines.slice(1)) expect(l.split(',')).toHaveLength(CSV_COLUMNS.length);
		expect(lines[1].startsWith('2026-11-20,50,45,5,90,2026-11-22,')).toBe(true);
		expect(csv.endsWith('\r\n')).toBe(true);
	});

	it('leaves empty cells for missing rates and dates, and only counts and dates appear', () => {
		const row = csvRow(
			stats('2026-11-21', {
				weeks8: { needed: 0, filled: 0, open: 0, rate: null },
				checklist: { date: null, withJob: 0, ticked: 0 }
			})
		);
		expect(row[4]).toBe('');
		expect(row[32]).toBe('');
		expect(row.every((v) => /^[\d-]*$/.test(String(v)))).toBe(true);
		expect(toCsv([])).toBe(`${CSV_COLUMNS.join(',')}\r\n`);
	});
});
