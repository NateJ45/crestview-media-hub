// Reading progress over the real migrations (node:sqlite): the percent only goes up, read_at is
// set once, the person is the caller's key, and only pages the reader may open are tracked.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, publish } from './documents';
import { guidesRead, readingFor, readingOf, saveReading } from './reading';
import { guideState } from '#lib/academy-library.js';
import { badgeFacts, earnedBadges } from '#lib/badges.js';
import { emptyFacts, READING_XP, xpEvents } from '#lib/xp.js';
import { archivePage, createPage } from './wiki';
import { guideToResume, kindTotals, offerResume, overall, readWord } from '#lib/reading.js';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const VOL = ['volunteer'] as const;
const WORSHIP = ['worship'] as const;

async function page(title: string, extra: { slug?: string; area?: string } = {}) {
	const r = await createPage(db, { title, body: `About ${title}.`, ...extra }, 'Sam');
	if (!r.ok) throw new Error(JSON.stringify(r));
	return r.page;
}

async function course(slug: string, team?: 'worship') {
	const r = await createDocument(
		db,
		{
			kind: 'course',
			slug,
			title: `Course ${slug}`,
			body: '',
			meta: {
				summary: 'Placeholder course.',
				job: null,
				level: 'Beginner',
				order: 1,
				...(team ? { team } : {}),
				lessons: [{ id: 'one', guide: `learn/${slug}/one`, minutes: 4, links: [] }],
				quiz: {
					passMark: 50,
					questions: [{ id: 'q1', prompt: 'P1', choices: ['a', 'b'], answer: 0, why: 'A.' }]
				}
			}
		},
		'Pat'
	);
	if (!r.ok) throw new Error(r.problem);
	await publish(db, r.doc.id, 'Pat');
}

describe('saveReading', () => {
	it('keeps the furthest point, moves the place, and sets read_at once', async () => {
		const g = await page('Mic check');
		const t1 = new Date('2026-12-01T10:00:00Z');
		let r = await saveReading(db, 'Sam', VOL, { page: g.id, percent: 60, block: 7 }, t1);
		expect(r).toMatchObject({ ok: true, reading: { percent: 60, atBlock: 7, readAt: null } });
		// Scrolling back up keeps 60% but remembers the new place.
		r = await saveReading(db, 'Sam', VOL, { page: g.id, percent: 20, block: 2 });
		expect(r).toMatchObject({ ok: true, reading: { percent: 60, atBlock: 2 } });
		const t2 = new Date('2026-12-01T10:05:00Z');
		r = await saveReading(db, 'Sam', VOL, { page: g.id, percent: 97, block: 12 }, t2);
		expect(r).toMatchObject({ ok: true, reading: { percent: 97, readAt: t2.toISOString() } });
		// Read once stays read, with the first time.
		await saveReading(db, 'Sam', VOL, { page: g.id, percent: 100, block: 13 });
		expect((await readingOf(db, 'Sam', g.id))?.readAt).toBe(t2.toISOString());
	});

	it('keys rows by the caller only and ignores a person field', async () => {
		const g = await page('Lights');
		await saveReading(db, 'Sam', VOL, { page: g.id, percent: 40, block: 4, person: 'Pat' });
		expect(await readingOf(db, 'Pat', g.id)).toBeNull();
		expect((await readingFor(db, 'Sam')).list).toHaveLength(1);
		const cols = (
			db.raw.prepare(`PRAGMA table_info(reading_progress)`).all() as { name: string }[]
		).map((c) => c.name);
		expect(cols).toEqual(['person', 'page_id', 'percent', 'at_block', 'updated_at', 'read_at']);
	});

	it('refuses bad input, archived pages and pages the reader may not open', async () => {
		const g = await page('Stream');
		expect(await saveReading(db, 'Sam', VOL, { page: g.id, percent: 'x', block: 1 })).toEqual({
			ok: false,
			status: 400
		});
		expect(await saveReading(db, 'Sam', VOL, { page: g.id, percent: 10, block: -1 })).toEqual({
			ok: false,
			status: 400
		});
		expect(await saveReading(db, 'Sam', VOL, { page: 'nope', percent: 10, block: 1 })).toEqual({
			ok: false,
			status: 404
		});
		// No guides capability (a youth creator off the rota): guides are not tracked.
		expect(
			await saveReading(db, 'guest:y1', ['youth:member'], { page: g.id, percent: 10, block: 1 })
		).toEqual({ ok: false, status: 404 });
		// A Creative member reads the guides since slice 5 of docs/TEAM-AUDIENCES-PLAN.md.
		expect(
			await saveReading(db, 'guest:c1', ['creative:member'], { page: g.id, percent: 10, block: 1 })
		).toMatchObject({ ok: true });
		await archivePage(db, g.id, 'Sam');
		expect(await saveReading(db, 'Sam', VOL, { page: g.id, percent: 10, block: 1 })).toEqual({
			ok: false,
			status: 404
		});
	});

	it('tracks a course lesson only through a course open to the reader', async () => {
		await course('band', 'worship');
		await course('sound');
		const band = await page('Band one', { slug: 'learn/band/one', area: 'course' });
		const sound = await page('Sound one', { slug: 'learn/sound/one', area: 'course' });
		// A lesson page needs its course.
		expect(await saveReading(db, 'Sam', VOL, { page: sound.id, percent: 30, block: 3 })).toEqual({
			ok: false,
			status: 404
		});
		expect(
			await saveReading(db, 'Sam', VOL, { page: sound.id, percent: 30, block: 3, course: 'sound' })
		).toMatchObject({ ok: true });
		// The wrong course for the page.
		expect(
			await saveReading(db, 'Sam', VOL, { page: band.id, percent: 30, block: 3, course: 'sound' })
		).toEqual({ ok: false, status: 404 });
		// A worship-only reader, keyed guest:, reads the worship course but not the AV one.
		expect(
			await saveReading(db, 'guest:w1', WORSHIP, {
				page: band.id,
				percent: 50,
				block: 5,
				course: 'band'
			})
		).toMatchObject({ ok: true });
		expect(
			await saveReading(db, 'guest:w1', WORSHIP, {
				page: sound.id,
				percent: 50,
				block: 5,
				course: 'sound'
			})
		).toEqual({ ok: false, status: 404 });
	});
});

describe('reading words and totals', () => {
	it('says Not started, a percent, or Read, never more than the reader has done', () => {
		expect(readWord(null)).toBe('Not started');
		expect(readWord({ percent: 0, readAt: null })).toBe('Not started');
		expect(readWord({ percent: 37, readAt: null })).toBe('37% read');
		expect(readWord({ percent: 96, readAt: null })).toBe('Read');
		expect(readWord({ percent: 40, readAt: '2026-12-01' })).toBe('Read');
	});

	it('offers to pick up only past the first screen of an unread page', () => {
		const r = { pageId: 'a', percent: 40, atBlock: 2, updatedAt: '', readAt: null };
		expect(offerResume(r)).toBe(false);
		expect(offerResume({ ...r, atBlock: 6 })).toBe(true);
		expect(offerResume({ ...r, atBlock: 6, readAt: 'x' })).toBe(false);
	});

	it('drops empty kinds and works out the percentages', () => {
		const rows = kindTotals([
			{ id: 'guides', label: 'Guides', done: 3, total: 12 },
			{ id: 'lessons', label: 'Course lessons', done: 9, total: 8 },
			{ id: 'practice', label: 'Practice', done: 0, total: 0 }
		]);
		expect(rows.map((r) => [r.id, r.done, r.percent])).toEqual([
			['guides', 3, 25],
			['lessons', 8, 100]
		]);
		expect(overall(rows)).toEqual({ done: 11, total: 20, percent: 55 });
	});
});

describe('reading in the game layer and the Library', () => {
	it('pays a guide once, only the first five of a day, and never a course lesson', async () => {
		await course('sound');
		const lesson = await page('Sound one', { slug: 'learn/sound/one', area: 'course' });
		const guides = [];
		for (let i = 0; i < 7; i++) guides.push(await page(`Guide ${i}`));
		const day = new Date('2026-12-01T09:00:00Z');
		for (const g of guides)
			await saveReading(db, 'Sam', VOL, { page: g.id, percent: 100, block: 1 }, day);
		await saveReading(
			db,
			'Sam',
			VOL,
			{ page: lesson.id, percent: 100, block: 1, course: 'sound' },
			day
		);
		const read = await guidesRead(db, 'Sam');
		expect(read).toHaveLength(7);
		expect(read.map((r) => r.pageId)).not.toContain(lesson.id);
		const events = xpEvents({ ...emptyFacts(), guidesRead: read }).filter(
			(e) => e.source === 'guide'
		);
		expect(events).toHaveLength(READING_XP.guidesPerDay);
		expect(events.every((e) => e.points === READING_XP.perGuide)).toBe(true);
		// Archiving a guide never takes its XP back.
		await archivePage(db, guides[0].id, 'Sam');
		expect(await guidesRead(db, 'Sam')).toHaveLength(7);
	});

	it('earns the reading badges from guides read', () => {
		const ids = (n: number) =>
			earnedBadges(
				badgeFacts(
					{
						...emptyFacts(),
						guidesRead: Array.from({ length: n }, (_, i) => ({ pageId: `p${i}`, at: '2026-12-01' }))
					},
					0
				)
			);
		expect(ids(0)).not.toContain('guide-first');
		expect(ids(1)).toContain('guide-first');
		expect(ids(9)).not.toContain('guides-10');
		expect(ids(10)).toContain('guides-10');
	});

	it('shows a guide state only once started, and picks the newest unfinished guide', () => {
		expect(guideState(undefined)).toBe('');
		expect(guideState({ percent: 0, readAt: null })).toBe('');
		expect(guideState({ percent: 42, readAt: null })).toBe('42% read');
		expect(guideState({ percent: 50, readAt: '2026-12-01' })).toBe('Read');
		const guides = [
			{ id: 'a', slug: 'a', title: 'A', summary: 'What A is for.' },
			{ id: 'b', slug: 'b', title: 'B' }
		];
		const r = (
			pageId: string,
			percent: number,
			updatedAt: string,
			readAt: string | null = null
		) => ({
			pageId,
			percent,
			atBlock: 4,
			updatedAt,
			readAt
		});
		expect(
			guideToResume([r('a', 30, '2026-12-01'), r('b', 60, '2026-12-02', 'x')], guides)
		).toMatchObject({ slug: 'a', summary: 'What A is for.', percent: 30 });
		expect(guideToResume([r('zzz', 30, '2026-12-03')], guides)).toBeNull();
	});
});
