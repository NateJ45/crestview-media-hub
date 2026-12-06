import { describe, expect, it } from 'vitest';
import { mediaPick, mediaShown, trainingView, type MediaFacts } from './admin-views.js';

const q = (s: string) => new URLSearchParams(s);

describe('trainingView', () => {
	it('is the table when the address says nothing or something unknown', () => {
		expect(trainingView(q(''))).toEqual({ view: 'table', job: 'camera' });
		expect(trainingView(q('view=cards&job=juggling'))).toEqual({ view: 'table', job: 'camera' });
	});
	it('reads the board and its job, and the courses grid', () => {
		expect(trainingView(q('view=board&job=sound'))).toEqual({ view: 'board', job: 'sound' });
		expect(trainingView(q('view=courses')).view).toBe('courses');
	});
});

describe('mediaPick', () => {
	it('falls back to All, no search, everything', () => {
		expect(mediaPick(q(''))).toEqual({ filter: 'all', q: '', batch: false });
		expect(mediaPick(q('show=secret&batch=yes')).filter).toBe('all');
		expect(mediaPick(q('show=secret&batch=yes')).batch).toBe(false);
	});
	it('reads the filter, the search (80 characters at most) and the batch', () => {
		expect(mediaPick(q('show=needs-details&q=font&batch=today'))).toEqual({
			filter: 'needs-details',
			q: 'font',
			batch: true
		});
		expect(mediaPick(q(`q=${'a'.repeat(200)}`)).q).toHaveLength(80);
	});
});

describe('mediaShown', () => {
	type Item = MediaFacts & { id: string };
	const item = (id: string, over: Partial<MediaFacts> = {}): Item => ({
		id,
		archived: false,
		ready: false,
		noRelease: false,
		noAlt: false,
		inBatch: false,
		hay: id,
		...over
	});
	const items = [
		item('ready', { ready: true, hay: 'the font at easter\n\nfont.jpg\nsam\nready' }),
		item('no-release', { noRelease: true, inBatch: true }),
		item('no-words', { noAlt: true }),
		item('old', { archived: true, ready: true, hay: 'an old font picture' })
	];
	const ids = (pick: Partial<Parameters<typeof mediaShown>[1]>) =>
		mediaShown(items, { filter: 'all', q: '', batch: false, ...pick }).map((m) => m.id);

	it('All shows every active item and never an archived one', () => {
		expect(ids({})).toEqual(['ready', 'no-release', 'no-words']);
	});
	it('Archived shows only archived items', () => {
		expect(ids({ filter: 'archived' })).toEqual(['old']);
	});
	it('each filter keeps its own rule', () => {
		expect(ids({ filter: 'ready' })).toEqual(['ready']);
		expect(ids({ filter: 'needs-release' })).toEqual(['no-release']);
		// Missing a description or a release.
		expect(ids({ filter: 'needs-details' })).toEqual(['no-release', 'no-words']);
	});
	it('the search ignores case, spaces at the ends and the wildcards, inside the filter', () => {
		expect(ids({ q: '  FONT ' })).toEqual(['ready']);
		expect(ids({ q: 'fo%nt_' })).toEqual(['ready']);
		expect(ids({ q: 'font', filter: 'archived' })).toEqual(['old']);
		expect(ids({ q: 'nothing like it' })).toEqual([]);
	});
	it('"what I added today" keeps only the batch', () => {
		expect(ids({ batch: true })).toEqual(['no-release']);
		expect(ids({ batch: true, filter: 'ready' })).toEqual([]);
	});
});
