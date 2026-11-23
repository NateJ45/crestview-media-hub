import { describe, expect, it } from 'vitest';
import {
	churchClock,
	inWords,
	lampFor,
	serviceStatus,
	servicesOver,
	watchPill,
	LIVE_MINUTES
} from './service-status';

describe('watchPill', () => {
	const d = {
		isoDate: '2026-11-29',
		services: [
			{ name: 'Traditional', time: '11:00' },
			{ name: 'Contemporary', time: '9:00' }
		]
	};
	// November is EST: 9:00 at church is 14:00Z.
	it('says Live while a service is on air', () => {
		expect(watchPill(new Date('2026-11-29T14:10:00Z'), d)).toEqual({
			state: 'live',
			label: 'Live: watch now'
		});
	});
	it('offers Watch within 30 minutes of the start', () => {
		expect(watchPill(new Date('2026-11-29T13:40:00Z'), d)).toEqual({
			state: 'next',
			label: 'Watch in 20 min'
		});
	});
	it('stays away earlier, on other days and after the last service', () => {
		expect(watchPill(new Date('2026-11-29T13:22:00Z'), d)).toBeNull();
		expect(watchPill(new Date('2026-11-25T15:00:00Z'), d)).toBeNull();
		expect(watchPill(new Date('2026-11-29T20:00:00Z'), d)).toBeNull();
	});
});

const day = {
	isoDate: '2026-11-29',
	services: [
		{ name: 'Traditional', time: '11:00' },
		{ name: 'Contemporary', time: '9:00' }
	]
};
// November is EST (UTC-5): 9:00 at church is 14:00Z.
const at = (iso: string) => new Date(iso);

describe('churchClock', () => {
	it('reads the church time, not UTC', () => {
		expect(churchClock(at('2026-11-30T03:30:00Z'))).toEqual({
			date: '2026-11-29',
			minutes: 22 * 60 + 30
		});
	});
	it('follows daylight saving', () => {
		// June is EDT (UTC-4).
		expect(churchClock(at('2026-06-07T13:00:00Z')).minutes).toBe(9 * 60);
	});
});

describe('serviceStatus', () => {
	it('is off air on a weekday, pointing at the first service', () => {
		const s = serviceStatus(at('2026-11-25T15:00:00Z'), day);
		expect(s.state).toBe('off');
		expect(s.service?.name).toBe('Contemporary');
		expect(s.days).toBe(4);
	});
	it('shows next before the first service', () => {
		const s = serviceStatus(at('2026-11-29T13:22:00Z'), day); // 8:22
		expect(s).toMatchObject({ state: 'next', minutes: 38 });
		expect(s.service?.name).toBe('Contemporary');
	});
	it('is live from the start time', () => {
		const s = serviceStatus(at('2026-11-29T14:00:00Z'), day);
		expect(s.state).toBe('live');
		expect(s.service?.name).toBe('Contemporary');
	});
	it('stops being live when the window closes', () => {
		const end = new Date(Date.parse('2026-11-29T14:00:00Z') + LIVE_MINUTES * 6e4);
		const s = serviceStatus(end, day);
		expect(s.state).toBe('next');
		expect(s.service?.name).toBe('Traditional');
	});
	it('is live for the second service', () => {
		expect(serviceStatus(at('2026-11-29T16:30:00Z'), day).service?.name).toBe('Traditional');
	});
	it('is off air after the last window, never live', () => {
		const s = serviceStatus(at('2026-11-29T18:30:00Z'), day);
		expect(s).toMatchObject({ state: 'off', service: null });
	});
	it('is never live on another day at the same time', () => {
		expect(serviceStatus(at('2026-11-22T14:10:00Z'), day).state).toBe('off');
	});
	it('gives one lamp per service', () => {
		const s = serviceStatus(at('2026-11-29T14:10:00Z'), day);
		expect(lampFor(s, day.services[1])).toBe('live');
		expect(lampFor(s, day.services[0])).toBe('off');
	});
});

describe('servicesOver', () => {
	// The last service is 11:00 (16:00Z); it stays live for LIVE_MINUTES.
	const lastEnd = Date.parse('2026-11-29T16:00:00Z') + LIVE_MINUTES * 6e4;
	it('is false before and during the last service', () => {
		expect(servicesOver(at('2026-11-29T14:30:00Z'), day)).toBe(false);
		expect(servicesOver(new Date(lastEnd - 6e4), day)).toBe(false);
	});
	it('is true once the last service has finished, that day only', () => {
		expect(servicesOver(new Date(lastEnd), day)).toBe(true);
		expect(servicesOver(at('2026-11-30T03:00:00Z'), day)).toBe(true);
		expect(servicesOver(at('2026-11-30T15:00:00Z'), day)).toBe(false);
	});
	it('is false with no services', () => {
		expect(servicesOver(at('2026-11-29T23:00:00Z'), { ...day, services: [] })).toBe(false);
	});
});

describe('inWords', () => {
	it('says minutes and hours', () => {
		expect(inWords(38)).toBe('38 min');
		expect(inWords(79)).toBe('1 hr 19 min');
		expect(inWords(120)).toBe('2 hr');
	});
});
