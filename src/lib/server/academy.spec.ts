// The guide "Read our ProPresenter guide" means while no leader has picked one, and the step of
// somebody's own learning path a guide is. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { WikiPageSummary } from '#lib/wiki/types.js';
import { guideStep, jobGuide } from './academy';
import { memoryD1 } from './d1-sqlite.testutil';
import { tickSelf } from './training-paths';

const page = (slug: string, more: Partial<WikiPageSummary> = {}) =>
	({ slug, title: slug, area: '', jobs: [], archivedAt: null, ...more }) as WikiPageSummary;

describe('jobGuide', () => {
	it("is the job's own guide section when there is one", () => {
		expect(jobGuide('pro', [page('sound'), page('slides'), page('slides/songs')])).toBe('slides');
		expect(jobGuide('camera', [page('cameras')])).toBe('cameras');
	});
	it('else the one guide tagged with the job, never a quick fix, a lesson or a put-away one', () => {
		const pages = [
			page('song-order', { jobs: ['pp'] }),
			page('no-picture', { jobs: ['pp'], area: 'troubleshooting' }),
			page('learn/one', { jobs: ['pp'], area: 'course' }),
			page('old', { jobs: ['pp'], archivedAt: '2026-12-01' })
		];
		expect(jobGuide('pro', pages)).toBe('song-order');
	});
	it('is empty when there is no one answer, so the page offers the list instead', () => {
		expect(jobGuide('pro', [page('a', { jobs: ['pp'] }), page('b', { jobs: ['pp'] })])).toBe('');
		expect(jobGuide('pro', [])).toBe('');
	});
});

describe('guideStep', () => {
	let db: ReturnType<typeof memoryD1>;
	const slides = page('slides', { title: 'Slides basics' });
	const person = (rota: string, pro: string) => {
		db.raw
			.prepare('INSERT INTO people (rota, full, status, sort) VALUES (?, ?, ?, 0)')
			.run(rota, `${rota} Example`, 'On rota');
		db.raw
			.prepare(
				'INSERT INTO training (name, camera, sound, pro, stream, note, sort) VALUES (?, ?, ?, ?, ?, ?, 0)'
			)
			.run(`${rota} Example`, '', '', pro, '', '');
	};
	beforeEach(() => {
		db = memoryD1();
		person('Sam', 'Training');
		person('Pat', 'Trained');
		person('Jordan', '');
	});

	it('is the step on the path of the job they are learning, and what comes after it', async () => {
		expect(await guideStep(db, 'Sam', slides, [slides])).toMatchObject({
			job: 'pro',
			id: 'start-guide',
			n: 2,
			total: 5,
			done: false,
			mine: true
		});
		// Read first, the video after: the next step is the first one still to do.
		await tickSelf(db, 'Sam', 'pro', 'start-guide', true);
		const after = await guideStep(db, 'Sam', slides, [slides]);
		expect(after).toMatchObject({ done: true });
		expect(after?.next).toMatch(/video/i);
	});

	it('is not theirs yet when they have neither started nor been marked as learning', async () => {
		expect(await guideStep(db, 'Jordan', slides, [slides])).toMatchObject({ mine: false });
		await tickSelf(db, 'Jordan', 'pro', 'start-video', true);
		expect(await guideStep(db, 'Jordan', slides, [slides])).toMatchObject({ mine: true });
	});

	it('is nothing for a job they are trained on, a guide no path names, or nobody signed in', async () => {
		expect(await guideStep(db, 'Pat', slides, [slides])).toBeNull();
		const songs = page('slides/songs', { jobs: ['pp'] });
		expect(await guideStep(db, 'Sam', songs, [slides, songs])).toBeNull();
		expect(await guideStep(db, 'Sam', page('welcome'), [page('welcome')])).toBeNull();
		expect(await guideStep(db, '', slides, [slides])).toBeNull();
	});
});
