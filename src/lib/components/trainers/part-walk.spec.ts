// Explore on the slides and stream practice screens, as the server draws it (the first paint):
// a phone gets one line and Start, a wide screen the first part's words, and every part named in
// the list has a place on the picture, or "Next" would light something nobody is taken to.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { EXPLORE_PARTS } from '#lib/content/slides-trainer.js';
import { REGIONS, SETUPS } from '#lib/content/stream-trainer.js';
import SlidesExplore from '../slides/SlidesExplore.svelte';
import StreamExplore from '../stream/StreamExplore.svelte';

vi.mock('$app/state', () => ({
	page: { url: new URL('https://hub.example/my/learn/slides'), data: {} }
}));

const places = (html: string) =>
	[...html.matchAll(/data-region="([^"]+)"/g)].map((m) => m[1]).sort();

describe('Explore, one part at a time', () => {
	const slides = render(SlidesExplore, { props: {} }).body;
	// The card with the words; the practice screen has a Previous and a Next of its own.
	const card = slides.slice(slides.indexOf('One part at a time'), slides.indexOf('id="walk-all"'));

	it('has one place on the slides screen for every part', () => {
		expect(places(slides)).toEqual(EXPLORE_PARTS.map((p) => p.key).sort());
	});

	it.each(SETUPS)('has one place on the stream screen for every part ($id)', ({ id }) => {
		const html = render(StreamExplore, { props: { setup: id } }).body;
		expect(places(html)).toEqual(REGIONS[id].map((r) => r.key).sort());
	});

	it('draws Start and the first part, with no way back and no Try it yet', () => {
		expect(card).toContain('Look round, one part at a time');
		expect(card).toContain(`${EXPLORE_PARTS.length} parts: what each one does`);
		expect(card).toContain(EXPLORE_PARTS[0].sunday);
		expect(card).toContain('Next');
		expect(card).not.toContain('Previous');
		expect(card).not.toContain('mode=try');
	});

	it('lists every part once, the first one marked', () => {
		const list = slides.slice(slides.indexOf('<ol', slides.indexOf('id="walk-all"')));
		expect(list.match(/<button/g)).toHaveLength(EXPLORE_PARTS.length);
		expect(list.match(/aria-current="true"/g)).toHaveLength(1);
	});
});
