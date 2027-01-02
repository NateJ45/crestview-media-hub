// The guide "Read our ProPresenter guide" means while no leader has picked one, and the step of
// somebody's own learning path a guide is. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { WikiPageSummary } from '#lib/wiki/types.js';
import { afterPass, guideStep, jobGuide, jobsFrom, type AcademyJob } from './academy';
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

describe('jobsFrom', () => {
	const steps = ['video', 'guide', 'shadow'].map((id) => ({ id, title: `The ${id} step` }));
	const path = (job: string, more: object) =>
		({
			job,
			label: job,
			tone: job,
			level: '',
			done: 0,
			total: 3,
			nextId: 'video',
			steps,
			...more
		}) as never;
	const rows = (...paths: never[]) => jobsFrom(paths as never, [], []);

	it('names the next step and says which one it is, yours first', () => {
		const [pro, sound] = rows(path('sound', {}), path('pro', { done: 1, nextId: 'guide' }));
		expect(pro).toMatchObject({ job: 'pro', mine: true, next: 'The guide step', at: 2 });
		expect(sound).toMatchObject({ job: 'sound', mine: false, next: 'The video step', at: 1 });
	});
	it('has no next step once every one is ticked', () => {
		expect(rows(path('pro', { done: 3, nextId: null }))[0]).toMatchObject({ next: '', at: 0 });
	});
});

describe('afterPass', () => {
	const job = (j: string, more: Partial<AcademyJob> = {}) =>
		({
			job: j,
			label: j,
			level: '',
			total: 5,
			at: 4,
			next: 'Shadow someone',
			mine: false,
			courses: [{ slug: 'one', title: 'One', passed: true }],
			...more
		}) as AcademyJob;

	it('is the next step of a path they are on, before one they are not', () => {
		expect(afterPass('one', [job('camera'), job('sound', { mine: true })])).toEqual({
			line: 'Next on your sound path: Shadow someone',
			go: 'Open step 4 of 5',
			href: '/my/learn/paths?job=sound'
		});
		expect(afterPass('one', [job('camera')])?.line).toBe('Next on the camera path: Shadow someone');
	});
	it('is another course for the job once they are trained on it, and nothing after the last one', () => {
		const two = { slug: 'two', title: 'Two', passed: false };
		const done = job('sound', { mine: true, level: 'Trained' });
		expect(afterPass('one', [{ ...done, courses: [...done.courses, two] }])).toEqual({
			line: 'Next course: Two',
			go: 'Open the course',
			href: '/my/learn/c/two'
		});
		expect(afterPass('one', [done])).toBeNull();
		expect(afterPass('other', [job('sound')])).toBeNull();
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
