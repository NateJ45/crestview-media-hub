// The guide "Read our ProPresenter guide" means while no leader has picked one.
import { describe, expect, it } from 'vitest';
import type { WikiPageSummary } from '#lib/wiki/types.js';
import { jobGuide, jobsFrom } from './academy';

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
