import { describe, expect, it } from 'vitest';
import {
	PACK_MINUTES,
	callTime,
	changedStations,
	countAt,
	focusService,
	hoursMinutes,
	minutesInWords,
	pathRank,
	readoutTime,
	runClock,
	stageWidths,
	stationState,
	stationSummary,
	timeline
} from './console';
import { LIVE_MINUTES } from './service-status';

// November is EST: church 11:00 is 16:00Z. Sound arrives 60 minutes ahead, so the call is 10:00.
const at = (hm: string) => new Date(`2026-11-29T${hm}:00-05:00`);
const hm = (m: number) =>
	`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const run = { isoDate: '2026-11-29', time: '11:00', arrive: 60 };

describe('readout text', () => {
	it('draws minutes and seconds, and hours only when there are some', () => {
		expect(readoutTime(0)).toBe('0:00');
		expect(readoutTime(754)).toBe('12:34');
		expect(readoutTime(3725)).toBe('1:02:05');
		expect(readoutTime(-5)).toBe('0:00');
	});
	it('says long counts in words and short ones as hours and minutes', () => {
		expect(minutesInWords(30)).toBe('under a minute');
		expect(minutesInWords(720)).toBe('12 min');
		expect(minutesInWords(3900)).toBe('1 h 5 min');
		expect(minutesInWords(7200)).toBe('2 h');
		expect(hoursMinutes(7500)).toBe('2h 05m');
	});
});

describe('runClock', () => {
	it('counts down to the call time first (Next lamp), to the second under an hour', () => {
		const c = runClock(at('09:30'), run);
		expect(c).toMatchObject({ phase: 'wait', lamp: 'next', word: 'Call', readout: '30:00' });
		expect(c.tick).toBe('second');
	});
	it('counts a long wait in hours and minutes, ticking by the half minute', () => {
		const c = runClock(at('07:00'), run);
		expect(c).toMatchObject({ phase: 'wait', readout: '3h 00m', tick: 'minute' });
	});
	it('counts down to going live once you are called in', () => {
		expect(runClock(at('10:00'), run)).toMatchObject({ phase: 'setup', readout: '1:00:00' });
		expect(runClock(at('10:45'), run)).toMatchObject({ phase: 'setup', readout: '15:00' });
	});
	it('is Live from the start with the time elapsed, then Pack down, then off', () => {
		expect(runClock(at('11:00'), run)).toMatchObject({
			phase: 'live',
			lamp: 'live',
			readout: '0:00'
		});
		expect(runClock(at('11:12'), run)).toMatchObject({
			phase: 'live',
			word: 'Live',
			readout: '12:00'
		});
		const end = 11 * 60 + LIVE_MINUTES;
		expect(runClock(at(hm(end)), run)).toMatchObject({
			phase: 'pack',
			word: 'Pack down',
			lamp: 'quiet'
		});
		expect(runClock(at(hm(end + PACK_MINUTES)), run).phase).toBe('done');
	});
	it('is quiet on any other day, with the days to go', () => {
		const c = runClock(new Date('2026-11-26T15:00:00-05:00'), run);
		expect(c).toMatchObject({ phase: 'off', lamp: 'quiet', days: 3 });
		expect(runClock(new Date('2026-11-30T15:00:00-05:00'), run).phase).toBe('done');
		expect(runClock(at('10:00'), null).phase).toBe('off');
	});
	it('uses the church clock, not the phone zone', () => {
		// 15:30Z is 10:30 in New York: setup, whatever zone the test machine is in.
		expect(runClock(new Date('2026-11-29T15:30:00Z'), run).phase).toBe('setup');
	});
});

describe('focusService', () => {
	const svcs = [
		{ name: 'Traditional', time: '11:00' },
		{ name: 'Contemporary', time: '9:00' }
	];
	it('picks the service whose time you are on, else the first of the day', () => {
		expect(focusService(svcs, '11:00')?.name).toBe('Traditional');
		expect(focusService(svcs, null)?.name).toBe('Contemporary');
		expect(focusService([], '9:00')).toBeUndefined();
	});
});

describe('timeline', () => {
	it('has four stages that follow each other and add up to the whole run', () => {
		const t = timeline(at('09:00'), run);
		expect(t.stages.map((s) => s.key)).toEqual(['arrive', 'setup', 'live', 'pack']);
		expect(t.stages.map((s) => s.at)).toEqual(['10:00', '10:10', '11:00', '12:15']);
		for (let i = 1; i < 4; i++) expect(t.stages[i].from).toBe(t.stages[i - 1].to);
		expect(stageWidths(t.stages).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
		expect(callTime(run)).toBe('10:00');
	});
	it('puts the needle only on the day, inside the run', () => {
		expect(timeline(at('09:00'), run)).toMatchObject({
			current: null,
			side: 'before',
			position: 0
		});
		const mid = timeline(at('11:30'), run);
		expect(mid).toMatchObject({ current: 'live', side: 'in' });
		expect(mid.position).toBeGreaterThan(0.2);
		expect(mid.position).toBeLessThan(0.9);
		expect(timeline(at('10:05'), run).current).toBe('arrive');
		expect(timeline(at('10:30'), run).current).toBe('setup');
		expect(timeline(at('12:30'), run).current).toBe('pack');
		expect(timeline(at('13:30'), run)).toMatchObject({
			current: null,
			side: 'after',
			position: 1
		});
		expect(timeline(new Date('2026-11-25T11:30:00-05:00'), run)).toMatchObject({
			current: null,
			position: null,
			side: ''
		});
	});
	it('keeps the arrive stage inside a short lead time', () => {
		const t = timeline(at('09:00'), { ...run, arrive: 5 });
		expect(t.stages[0].to - t.stages[0].from).toBe(300);
		expect(t.stages[1].to - t.stages[1].from).toBe(0);
	});
});

describe('stations', () => {
	it('gives each station one calm state: Not yet is never a no', () => {
		expect(stationState({ needed: true, confirmed: false })).toBe('needed');
		expect(stationState({ needed: false, confirmed: true })).toBe('confirmed');
		expect(stationState({ needed: false, confirmed: false })).toBe('notyet');
		// A confirmation on a slot nobody holds does not count.
		expect(stationState({ needed: true, confirmed: true })).toBe('needed');
	});
	it('sums a service in words', () => {
		const m = (needed: boolean, confirmed: boolean) => ({ needed, confirmed });
		expect(stationSummary([m(false, true), m(false, false), m(false, true)])).toMatchObject({
			confirmed: 2,
			filled: 3,
			words: '2 of 3 confirmed'
		});
		expect(stationSummary([m(false, true), m(true, false)]).words).toBe('1 of 2 filled');
		expect(stationSummary([m(true, false)]).words).toBe('No one yet');
	});
	it('lists only the stations whose lamp changed, never new or unchanged ones', () => {
		const a = new Map([
			['x', 'needed'],
			['y', 'notyet'],
			['z', 'notyet']
		] as const);
		const b = new Map([
			['x', 'notyet'],
			['y', 'notyet'],
			['w', 'confirmed']
		] as const);
		expect(changedStations(a, b)).toEqual(['x']);
	});
});

describe('pathRank', () => {
	it('follows the Training tab words, from Shadowing up', () => {
		expect(pathRank('')).toEqual({ stage: 'shadowing', index: 0 });
		expect(pathRank('Not trained').stage).toBe('shadowing');
		expect(pathRank('Training')).toEqual({ stage: 'training', index: 1 });
		expect(pathRank('Trained')).toEqual({ stage: 'trained', index: 2 });
		expect(pathRank(null).stage).toBe('shadowing');
	});
});

describe('countAt', () => {
	it('eases out to the target and stays inside 0 to the target', () => {
		expect(countAt(40, 0)).toBe(0);
		expect(countAt(40, 1)).toBe(40);
		expect(countAt(40, 2)).toBe(40);
		expect(countAt(40, -1)).toBe(0);
		expect(countAt(40, 0.5)).toBeGreaterThan(20);
	});
});
