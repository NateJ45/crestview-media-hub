// The game layer over the real migrations (node:sqlite) and the fixture rota (placeholder
// names): facts come from existing tables, "seen" only moves forward, rewards are gated by
// level, one person never sees another's numbers, and nothing here touches the Training tab.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { createDocument, publish } from './documents';
import { lessonMarks, liveCourse, markLesson, openDraw, submitQuiz } from './courses';
import { tickSelf } from './training-paths';
import { claimShoot, createShoot, markUploaded } from './shoots';
import {
	buildProfile,
	loadXp,
	loadXpFacts,
	markXpSeen,
	readXpSeen,
	saveReward,
	sundaysServed
} from './xp';

const TODAY = '2026-12-20';
let db: ReturnType<typeof memoryD1>;

const who = (person: string, rota: string | null = person) => ({
	person,
	rota,
	roles: ['volunteer'] as const,
	today: TODAY
});

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

const META = {
	summary: 'Placeholder.',
	job: null,
	level: 'Beginner',
	order: 1,
	lessons: [
		{ id: 'one', guide: 'learn/test/one', minutes: 4, links: [] },
		{ id: 'two', guide: 'learn/test/two', minutes: 4, links: [] }
	],
	quiz: {
		passMark: 50,
		questions: [
			{ id: 'q1', prompt: 'P1', choices: ['a', 'b'], answer: 0, why: 'A.' },
			{ id: 'q2', prompt: 'P2', choices: ['a', 'b'], answer: 1, why: 'B.' }
		]
	}
};
async function course() {
	const r = await createDocument(
		db,
		{ kind: 'course', slug: 'test', title: 'Test', body: '', meta: META },
		'Pat'
	);
	if (!r.ok) throw new Error(r.problem);
	await publish(db, r.doc.id, 'Pat');
}

describe('sundays served', () => {
	it('counts past service days a person held a job, once each, never future ones', async () => {
		const mine = await sundaysServed(db, 'Jordan', TODAY);
		expect(mine.length).toBeGreaterThan(0);
		expect(new Set(mine).size).toBe(mine.length);
		expect(mine.every((d) => d < TODAY)).toBe(true);
		expect(await sundaysServed(db, 'Jordan', '2000-01-01')).toEqual([]);
		expect(await sundaysServed(db, '', TODAY)).toEqual([]);
		expect(await sundaysServed(db, 'Nobody At All', TODAY)).toEqual([]);
	});
});

const draw = async (person: string) => openDraw(db, person, (await liveCourse(db, 'test'))!);

describe('facts and the profile', () => {
	it('gives day-one credit from past work and counts only the person own rows', async () => {
		await course();
		await markLesson(db, 'Jordan', 'test', 'one', true);
		await markLesson(db, 'Jordan', 'test', 'two', true);
		await submitQuiz(db, 'Jordan', 'test', (await draw('Jordan')).id, { q1: 0, q2: 1 });
		await tickSelf(db, 'Jordan', 'sound', 'start-guide', true);
		const jordan = buildProfile(await loadXpFacts(db, who('Jordan')), null, TODAY);
		const pat = buildProfile(await loadXpFacts(db, who('Pat')), null, TODAY);
		expect(jordan.total).toBeGreaterThan(pat.total);
		expect(jordan.totals.bySource.lesson.count).toBe(2);
		expect(jordan.totals.bySource.quiz.count).toBe(1);
		expect(jordan.totals.bySource['quiz-first'].count).toBe(1);
		expect(jordan.totals.bySource.course.count).toBe(1);
		expect(jordan.totals.bySource['step-self'].count).toBe(1);
		expect(pat.totals.bySource.lesson.count).toBe(0);
		expect(jordan.earned).toEqual(
			expect.arrayContaining(['first-lesson', 'first-quiz', 'first-step', 'course-1'])
		);
	});

	it('counts the person own uploaded shoots only, not claims still to upload', async () => {
		const made = await createShoot(
			db,
			{
				title: 'Placeholder shoot',
				date: '2026-12-27',
				start: '10:00',
				endTime: '11:00',
				place: 'Hall',
				kind: 'both',
				needs: 2,
				brief: '',
				albumUrl: ''
			},
			'Pat'
		);
		if (!made.ok) throw new Error(made.problem);
		const id = made.shoot.id;
		await claimShoot(db, id, 'Jordan', 'photo', TODAY);
		await claimShoot(db, id, 'Sam', 'video', TODAY);
		const before = buildProfile(await loadXpFacts(db, who('Jordan')), null, TODAY);
		expect(before.totals.bySource.shoot.count).toBe(0);
		expect((await markUploaded(db, id, 'Jordan', '', '')).ok).toBe(true);
		const jordan = buildProfile(await loadXpFacts(db, who('Jordan')), null, TODAY);
		const sam = buildProfile(await loadXpFacts(db, who('Sam')), null, TODAY);
		expect(jordan.totals.bySource.shoot).toEqual({ points: 30, count: 1 });
		expect(sam.totals.bySource.shoot.count).toBe(0);
	});

	it('unticking a step lowers nothing the app announces: it just stops counting', async () => {
		await tickSelf(db, 'Jordan', 'sound', 'start-guide', true);
		const a = buildProfile(await loadXpFacts(db, who('Jordan')), null, TODAY);
		await tickSelf(db, 'Jordan', 'sound', 'start-guide', false);
		const b = buildProfile(await loadXpFacts(db, who('Jordan')), null, TODAY);
		expect(a.total - b.total).toBe(10);
		expect(b.totals.bySource['step-self'].count).toBe(0);
	});

	it('a failed quiz earns nothing', async () => {
		await course();
		await submitQuiz(db, 'Jordan', 'test', (await draw('Jordan')).id, { q1: 1, q2: 0 });
		const p = buildProfile(await loadXpFacts(db, who('Jordan')), null, TODAY);
		expect(p.totals.bySource.quiz.count).toBe(0);
		expect(p.earned).not.toContain('first-quiz');
	});

	it('a person with no rota row (a worship-only reader) gets courses only', async () => {
		await course();
		await markLesson(db, 'guest:abc', 'test', 'one', true);
		const bundle = await loadXpFacts(db, {
			person: 'guest:abc',
			rota: null,
			roles: ['worship'],
			today: TODAY
		});
		expect(bundle.facts.steps).toEqual([]);
		expect(bundle.facts.sundays).toEqual([]);
		// The worship role sees only worship courses, so this team course gives them nothing.
		expect(bundle.facts.lessons).toEqual([]);
		expect(buildProfile(bundle, null, TODAY).total).toBe(0);
	});

	it('does not write the Training tab or anything but its own table', async () => {
		const before = JSON.stringify(
			(await db.prepare('SELECT * FROM training ORDER BY name').all()).results
		);
		await loadXp({}, db, who('Jordan'));
		await markXpSeen(db, 'Jordan', 3, ['first-step']);
		const after = JSON.stringify(
			(await db.prepare('SELECT * FROM training ORDER BY name').all()).results
		);
		expect(after).toBe(before);
	});

	it('shares one profile per request owner', async () => {
		const owner = {};
		const a = loadXp(owner, db, who('Jordan'));
		const b = loadXp(owner, db, who('Jordan'));
		expect(a).toBe(b);
		expect(loadXp({}, db, who('Jordan'))).not.toBe(a);
	});
});

describe('seen, moments and rewards', () => {
	it('shows every level and badge once, then nothing', async () => {
		await tickSelf(db, 'Jordan', 'sound', 'start-guide', true);
		const first = buildProfile(await loadXpFacts(db, who('Jordan')), null, TODAY);
		expect(first.moment.badges.length).toBeGreaterThan(0);
		await markXpSeen(db, 'Jordan', first.level.def.level, first.earned);
		const seen = await readXpSeen(db, 'Jordan');
		const again = buildProfile(await loadXpFacts(db, who('Jordan')), seen, TODAY);
		expect(again.moment).toEqual({ level: null, badges: [] });
	});

	it('only moves forward: the level never drops and badges only join', async () => {
		await markXpSeen(db, 'Jordan', 5, ['a', 'b']);
		await markXpSeen(db, 'Jordan', 2, ['c']);
		const s = await readXpSeen(db, 'Jordan');
		expect(s?.level).toBe(5);
		expect(s?.badges).toEqual(['a', 'b', 'c']);
	});

	it('is per person: one person seen does not clear another', async () => {
		await markXpSeen(db, 'Jordan', 4, ['x']);
		expect(await readXpSeen(db, 'Pat')).toBeNull();
	});

	it('saves a reward only when the level has unlocked it, and keeps the seen marks', async () => {
		await markXpSeen(db, 'Jordan', 3, ['x']);
		expect((await saveReward(db, 'Jordan', 3, 'pp', 'solid')).ok).toBe(true);
		expect(await readXpSeen(db, 'Jordan')).toMatchObject({
			accent: 'pp',
			frame: 'solid',
			level: 3,
			badges: ['x']
		});
		expect((await saveReward(db, 'Jordan', 3, 'video', 'solid')).ok).toBe(false);
		expect((await saveReward(db, 'Jordan', 3, 'pp', 'double')).ok).toBe(false);
		expect((await saveReward(db, 'Jordan', 3, 'nope', 'solid')).ok).toBe(false);
		const fresh = await saveReward(db, 'Pat', 1, '', 'none');
		expect(fresh.ok).toBe(true);
		expect((await readXpSeen(db, 'Pat'))?.frame).toBe('none');
	});

	it('folds a locked stored reward back to the default in the profile', async () => {
		await saveReward(db, 'Jordan', 7, 'video', 'double');
		const seen = await readXpSeen(db, 'Jordan');
		const p = buildProfile(await loadXpFacts(db, who('Jordan')), seen, TODAY);
		expect(p.reward).toEqual({ accent: '', frame: 'segments' });
	});
});

describe('lessons stay the same data', () => {
	it('reading marks does not change them', async () => {
		await course();
		await markLesson(db, 'Jordan', 'test', 'one', true);
		await loadXp({}, db, who('Jordan'));
		expect(await lessonMarks(db, 'Jordan')).toHaveLength(1);
	});
});
