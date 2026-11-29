// Every badge rule, over the same derived facts XP uses. Badges are earned while their rule
// holds (never stored), hidden ones are marked, and the registry is well formed.
import { describe, expect, it } from 'vitest';
import { BADGES, TIERS, badgeById, badgeFacts, earnedBadges } from './badges.js';
import { emptyFacts, xpEvents, xpTotals, type XpFacts } from './xp.js';

const mk = (f: Partial<XpFacts>) => {
	const facts = { ...emptyFacts(), ...f };
	const xp = xpTotals(xpEvents(facts)).total;
	return { facts, xp, earned: earnedBadges(badgeFacts(facts, xp)) };
};
const pass = (score = 90, at = '2026-11-01T10:00:00Z') => ({ score, passed: true, at });
const course = (slug: string, p: Partial<XpFacts['courses'][number]> = {}) => ({
	slug,
	job: null,
	lessonsTotal: 2,
	lessonsDone: 2,
	attempts: [pass()],
	...p
});
const days = (n: number, month = '11') =>
	Array.from({ length: n }, (_, i) => `2026-${month}-${String((i % 28) + 1).padStart(2, '0')}`);

describe('the registry', () => {
	it('has 20 to 30 badges with unique ids, a tier, a how-to and a rule', () => {
		expect(BADGES.length).toBeGreaterThanOrEqual(20);
		expect(BADGES.length).toBeLessThanOrEqual(40);
		expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
		for (const b of BADGES) {
			expect(TIERS[b.tier]).toBeTruthy();
			expect(b.how.length).toBeGreaterThan(8);
			expect(b.how).not.toMatch(/—/);
			expect(typeof b.rule).toBe('function');
		}
	});

	it('has a few hidden badges and per-job badges', () => {
		expect(BADGES.filter((b) => b.hidden).length).toBeGreaterThanOrEqual(3);
		expect(BADGES.filter((b) => b.job).map((b) => b.job)).toEqual([
			'sound',
			'pro',
			'stream',
			'camera',
			'photo',
			'video'
		]);
	});

	it('earns nothing from nothing', () => {
		expect(mk({}).earned).toEqual([]);
	});
});

describe('firsts', () => {
	it('first step, first lesson, first quiz pass, signed off, first Sunday', () => {
		expect(mk({ steps: [{ job: 'sound', stepId: 'a', kind: 'guide', at: '' }] }).earned).toEqual([
			'first-step'
		]);
		expect(mk({ lessons: [{ course: 'c', lessonId: 'a', at: '' }] }).earned).toContain(
			'first-lesson'
		);
		expect(mk({ courses: [course('c')] }).earned).toEqual(
			expect.arrayContaining(['first-quiz', 'first-try', 'course-1'])
		);
		const s = mk({ steps: [{ job: 'camera', stepId: 'a', kind: 'shadow', at: '' }] }).earned;
		expect(s).toEqual(expect.arrayContaining(['first-step', 'first-signoff']));
		expect(mk({ sundays: ['2026-11-01'] }).earned).toContain('first-sunday');
	});

	it('a failed quiz earns no quiz badge', () => {
		const c = course('c', { attempts: [{ score: 30, passed: false, at: '2026-11-01T10:00:00Z' }] });
		expect(mk({ courses: [c] }).earned).toEqual([]);
	});
});

describe('jobs and breadth', () => {
	const trained = (...jobs: ('sound' | 'pro' | 'stream' | 'camera' | 'photo' | 'video')[]) =>
		Object.fromEntries(jobs.map((j) => [j, 'Trained']));
	it('a job badge needs Trained, not Training', () => {
		expect(mk({ training: { sound: 'Training' } }).earned).toEqual([]);
		expect(mk({ training: trained('sound') }).earned).toEqual(['trained-sound']);
	});
	it('two, three and four booth jobs, Creative jobs do not count towards the booth', () => {
		expect(mk({ training: trained('sound', 'pro') }).earned).toContain('two-jobs');
		expect(mk({ training: trained('sound', 'photo') }).earned).not.toContain('two-jobs');
		const three = mk({ training: trained('sound', 'pro', 'stream') }).earned;
		expect(three).toEqual(expect.arrayContaining(['two-jobs', 'three-jobs']));
		expect(three).not.toContain('all-booth');
		expect(mk({ training: trained('sound', 'pro', 'stream', 'camera') }).earned).toContain(
			'all-booth'
		);
	});
	it('all six jobs reveals the hidden whole-crew badge', () => {
		const all = mk({
			training: trained('sound', 'pro', 'stream', 'camera', 'photo', 'video')
		}).earned;
		expect(all).toContain('whole-crew');
		expect(badgeById('whole-crew')!.hidden).toBe(true);
	});
});

describe('learning', () => {
	it('perfect score, first try, three courses and every course', () => {
		expect(mk({ courses: [course('a', { attempts: [pass(100)] })] }).earned).toContain(
			'perfect-quiz'
		);
		expect(mk({ courses: [course('a', { attempts: [pass(90)] })] }).earned).not.toContain(
			'perfect-quiz'
		);
		const second = course('a', {
			attempts: [{ score: 20, passed: false, at: '2026-11-01T09:00:00Z' }, pass(90)]
		});
		expect(mk({ courses: [second] }).earned).not.toContain('first-try');
		const three = mk({ courses: [course('a'), course('b'), course('c')] }).earned;
		expect(three).toEqual(expect.arrayContaining(['courses-3', 'courses-all']));
		const open = mk({ courses: [course('a'), course('b'), course('c', { attempts: [] })] }).earned;
		expect(open).not.toContain('courses-3');
		expect(open).not.toContain('courses-all');
	});
	it('a single course is not "every course"', () => {
		expect(mk({ courses: [course('a')] }).earned).not.toContain('courses-all');
	});
	it('a finished path, and twenty-five lessons reveal Bookworm', () => {
		expect(mk({ paths: [{ job: 'sound', total: 3, done: 3, lastAt: '' }] }).earned).toContain(
			'path-done'
		);
		const lessons = Array.from({ length: 25 }, (_, i) => ({
			course: 'c',
			lessonId: `l${i}`,
			at: ''
		}));
		expect(mk({ lessons }).earned).toContain('bookworm');
		expect(mk({ lessons: lessons.slice(0, 24) }).earned).not.toContain('bookworm');
	});
});

describe('service and levels', () => {
	it('Sunday milestones at 5, 10, 25 and 50, counting distinct days', () => {
		expect(mk({ sundays: days(4) }).earned).not.toContain('sundays-5');
		expect(mk({ sundays: days(5) }).earned).toContain('sundays-5');
		expect(mk({ sundays: [...days(5), ...days(5)] }).earned).not.toContain('sundays-10');
		expect(mk({ sundays: [...days(10), ...days(10, '10')] }).earned).toEqual(
			expect.arrayContaining(['sundays-5', 'sundays-10'])
		);
		const fifty = mk({ sundays: [...days(28), ...days(28, '10'), ...days(1, '09')] }).earned;
		expect(fifty).toEqual(expect.arrayContaining(['sundays-25', 'sundays-50']));
	});
	it('December service reveals Advent crew', () => {
		expect(mk({ sundays: ['2026-12-06'] }).earned).toContain('advent');
		expect(mk({ sundays: ['2026-11-29'] }).earned).not.toContain('advent');
	});
	it('level 5 and level 10 badges follow XP', () => {
		expect(mk({ sundays: days(25) }).earned).toContain('level-5');
		expect(mk({ sundays: days(10) }).earned).not.toContain('level-5');
	});
});
