// The weekly rhythm and milestones: kind words, weeks from Monday, earned first. Placeholders.
import { describe, expect, it } from 'vitest';
import { courseProgress, doneParam } from './courses';
import { milestones, rhythm, rhythmWords, weekOf } from './learning-rhythm';

describe('weekOf', () => {
	it('starts weeks on Monday', () => {
		expect(weekOf(new Date('2026-11-23T10:00:00Z'))).toBe('2026-11-23'); // a Monday
		expect(weekOf(new Date('2026-11-29T23:00:00Z'))).toBe('2026-11-23'); // the Sunday after
	});
});

describe('rhythm', () => {
	const now = new Date('2026-11-25T12:00:00Z');
	it('counts the last six weeks, oldest first, this week last', () => {
		const w = rhythm(
			['2026-11-24T09:00:00Z', '2026-11-24T10:00:00Z', '2026-11-10T09:00:00Z', 'nope'],
			now
		);
		expect(w).toHaveLength(6);
		expect(w.at(-1)).toEqual({ week: '2026-11-23', count: 2, current: true });
		expect(w.find((x) => x.week === '2026-11-09')?.count).toBe(1);
		expect(w[0].week).toBe('2026-10-19');
	});
	it('never scolds a quiet week', () => {
		expect(rhythmWords(rhythm([], now))).toMatch(/whenever suits you/);
		expect(rhythmWords(rhythm(['2026-11-10T09:00:00Z'], now))).toMatch(/quiet week/);
		expect(rhythmWords(rhythm(['2026-11-24T09:00:00Z'], now))).toBe(
			'1 thing done this week. Nice work.'
		);
	});
});

describe('milestones', () => {
	const lessons = [{ id: 'a', guide: 'g', minutes: 1, links: [] }];
	const courses = [
		{ slug: 'sound-101', title: 'Sound 101: The desk', job: 'sound' },
		{ slug: 'media-101', title: 'Media Team 101', job: null }
	];
	it('puts earned ones first, oldest first, then the ones to aim for', () => {
		const progress = {
			'sound-101': courseProgress(
				{ lessons },
				['a'],
				[{ score: 100, passed: true, at: '2026-11-20T00:00:00Z' }]
			),
			'media-101': courseProgress({ lessons }, [], [])
		};
		const m = milestones(courses, progress, '2026-11-18T00:00:00Z', ['sound']);
		expect(m.filter((x) => x.earned).map((x) => x.id)).toEqual([
			'first-lesson',
			'first-pass',
			'course:sound-101',
			'job:sound'
		]);
		expect(m.find((x) => x.id === 'course:sound-101')?.label).toBe('Finished Sound 101');
		expect(m.at(-1)).toMatchObject({ id: 'course:media-101', earned: false });
	});
	it('skips a job with no courses and starts with nothing earned', () => {
		const m = milestones(courses, {}, null, ['camera']);
		expect(m.some((x) => x.id === 'job:camera')).toBe(false);
		expect(m.every((x) => !x.earned)).toBe(true);
	});
});

describe('doneParam', () => {
	it('reads only a lesson number inside the course', () => {
		expect(doneParam(new URL('http://x/?done=2'), 5)).toBe(2);
		expect(doneParam(new URL('http://x/?done=9'), 5)).toBeNull();
		expect(doneParam(new URL('http://x/?done=a'), 5)).toBeNull();
		expect(doneParam(new URL('http://x/'), 5)).toBeNull();
	});
});
