import { describe, expect, it } from 'vitest';
import { pickHelp } from './help-links';

type P = Parameters<typeof pickHelp>[0]['pages'][number];
const page = (slug: string, o: Partial<P> = {}): P => ({
	slug,
	title: `Guide ${slug}`,
	archivedAt: null,
	jobs: [],
	area: '',
	position: 0,
	...o
});
const card = (slug: string, job: string, archived = false) => ({
	slug,
	title: `Card ${slug}`,
	job,
	archived
});

describe('pickHelp', () => {
	it('shows nothing when nothing matches', () => {
		expect(
			pickHelp({ jobs: ['sound'], pages: [page('stream/setup')], cards: [card('a', 'cam')] })
		).toEqual([]);
		expect(pickHelp({ jobs: [], pages: [page('sound/mixer')], cards: [] })).toEqual([]);
	});

	it('takes cards and guides turn about, at most three', () => {
		const out = pickHelp({
			jobs: ['sound'],
			pages: [page('sound/a'), page('sound/b'), page('sound/c')],
			cards: [card('no-sound', 'sound'), card('hum', 'sound')]
		});
		expect(out.map((l) => l.kind)).toEqual(['card', 'guide', 'card']);
		expect(out[0].href).toBe('/my/help?card=no-sound');
		expect(out[1].href).toBe('/wiki/sound/a');
	});

	it('prefers job tags, skips archived, course lessons and excluded guides', () => {
		const out = pickHelp({
			jobs: ['pp'],
			pages: [
				page('other/x', { jobs: ['pp'], position: 5 }),
				page('slides/old', { archivedAt: '2026-01-01' }),
				page('slides/setup'),
				page('learn/c/l', { jobs: ['pp'], area: 'course' })
			],
			cards: [card('gone', 'pp', true)],
			exclude: ['slides/setup']
		});
		expect(out.map((l) => l.href)).toEqual(['/wiki/other/x']);
	});

	it('falls back to the section front page, and Photo uses Creative', () => {
		expect(
			pickHelp({ jobs: ['sound'], pages: [page('sound')], cards: [] }).map((l) => l.href)
		).toEqual(['/wiki/sound']);
		expect(pickHelp({ jobs: ['photo'], pages: [page('creative/gear')], cards: [] })).toHaveLength(
			1
		);
	});
});
