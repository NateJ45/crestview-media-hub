import { describe, expect, it } from 'vitest';
import { defaultPage } from '#lib/content/pages/index.js';
import { benchPhotoRefs } from './bench';

describe('bench photos', () => {
	it('falls back to each job default when the page has no jobs block', () => {
		const refs = benchPhotoRefs([]);
		expect(refs.sound).toMatch(/^media:/);
		expect(refs.cam).toBeUndefined();
	});

	it("takes the page's own jobs block pick first", () => {
		const blocks = defaultPage('av').blocks.map((b) =>
			b.type === 'controlRoom'
				? {
						...b,
						jobs: b.jobs.map((j) => (j.key === 'sound' ? { ...j, photo: 'media:picked' } : j))
					}
				: b
		);
		expect(benchPhotoRefs(blocks).sound).toBe('media:picked');
	});

	it('ignores a hidden jobs block', () => {
		const blocks = defaultPage('av').blocks.map((b) =>
			b.type === 'controlRoom'
				? { ...b, hidden: true, jobs: b.jobs.map((j) => ({ ...j, photo: 'media:picked' })) }
				: b
		);
		expect(benchPhotoRefs(blocks).sound).not.toBe('media:picked');
	});
});
