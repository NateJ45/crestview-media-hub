// The learner stream's pure rules: badges close to earning, a newcomer's planned first Sunday
// in "Your next Sundays", and the Academy's Courses tab appearing once a course exists.
import { describe, expect, it } from 'vitest';
import { closeToEarning, type BadgeFacts } from '#lib/badges.js';
import { academyTabs } from '#lib/team.js';
import { withFirstSunday, type MySundaysData, type SundayCard } from './team-sundays.js';

const facts = (over: Partial<BadgeFacts>): BadgeFacts => ({
	xp: 0,
	level: 1,
	lessons: 0,
	quizPasses: 0,
	firstTryPasses: 0,
	perfectQuiz: false,
	coursesFinished: 0,
	coursesTotal: 0,
	steps: 0,
	signedSteps: 0,
	pathsDone: 0,
	trainedJobs: [],
	sundays: 0,
	advent: false,
	drillsTried: 0,
	drillsClean: 0,
	thanks: {},
	guidesRead: 0,
	yearsOn: 0,
	...over
});

describe('closeToEarning', () => {
	it('lists started goals nearest first, with the real numbers', () => {
		const out = closeToEarning(facts({ sundays: 4, drillsTried: 2 }), [], 8);
		expect(out[0]).toMatchObject({ id: 'sundays-5', have: 4, need: 5 });
		expect(out.map((x) => x.id)).toContain('drills-all');
	});
	it('leaves out earned badges, untouched goals and hidden badges', () => {
		const out = closeToEarning(facts({ sundays: 4 }), ['sundays-5']);
		expect(out.map((x) => x.id)).not.toContain('sundays-5');
		expect(closeToEarning(facts({}), [])).toEqual([]);
	});
});

const card = (date: string): SundayCard => ({
	id: date,
	date,
	special: false,
	note: '',
	jobs: [],
	standby: false,
	learning: false,
	away: false,
	when: '',
	confirmed: false
});
const data = (upcoming: SundayCard[]): MySundaysData => ({
	next: null,
	ready: null,
	upcoming,
	coordinators: '',
	version: '',
	servedToday: false
});

describe('withFirstSunday', () => {
	const plan = { date: '2026-12-06', jobLabel: 'Sound', buddy: 'Jordan' };
	it('adds the planned day in date order, as a row with nothing to confirm', () => {
		const out = withFirstSunday(data([card('2026-12-27')]), plan, '2026-11-29');
		expect(out.upcoming.map((c) => c.date)).toEqual(['2026-12-06', '2026-12-27']);
		expect(out.upcoming[0].shadow).toEqual({ job: 'Sound', buddy: 'Jordan' });
		expect(out.upcoming[0].jobs).toEqual([]);
	});
	it('does nothing for no plan, a past day or a day already on the rota', () => {
		const d = data([card('2026-12-06')]);
		expect(withFirstSunday(d, null, '2026-11-29')).toBe(d);
		expect(withFirstSunday(d, plan, '2026-12-20')).toBe(d);
		expect(withFirstSunday(d, plan, '2026-11-29')).toBe(d);
	});
});

describe('academyTabs', () => {
	it('is job-first: Home, My jobs, Library, Progress (ACADEMY-PLAN phases 3 and 4)', () => {
		const roles = ['volunteer'] as Parameters<typeof academyTabs>[0];
		expect(academyTabs(roles).map((t) => t.label)).toEqual([
			'Home',
			'My jobs',
			'Library',
			'Progress'
		]);
		expect(academyTabs(roles).map((t) => t.href)).not.toContain('/my/learn/courses');
	});
});
