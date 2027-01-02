// Explore on the four practice screens, as the server draws it (the first paint):
// a phone gets one line and Start, a wide screen the first part's words, and every part named in
// the list has a place on the picture, or "Next" would light something nobody is taken to.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { EXPLORE_PARTS } from '#lib/content/slides-trainer.js';
import { DESK_CONTROLS } from '#lib/content/desk-controls.js';
import { REGIONS, SETUPS } from '#lib/content/stream-trainer.js';
import { PANELS } from '#lib/panels/index.js';
import DeskExplore from '../desk/DeskExplore.svelte';
import PanelExplore from '../panels/PanelExplore.svelte';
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

describe('Explore, one control at a time', () => {
	const keys = (html: string, name: string) =>
		[...html.matchAll(new RegExp(`${name}="([^"]+)"`, 'g'))].map((m) => m[1]).sort();
	const waits = (html: string) => /class="walk[^"]* waiting/.test(html);
	const split = (html: string) => {
		const at = html.indexOf('aria-label="One control at a time"');
		return { picture: html.slice(0, at), words: html.slice(at) };
	};

	it.each(PANELS)('has one place on the drawing for every control of $id', (panel) => {
		const html = render(PanelExplore, { props: { panel, checked: false } }).body;
		const { picture, words } = split(html);
		const ids = panel.controls.map((c) => c.id).sort();
		expect(keys(picture, 'data-control')).toEqual(ids);
		expect(keys(words, 'data-control')).toEqual(ids);
		expect(words).toContain(`${ids.length} controls: what each one does`);
		expect(picture).toContain('Being checked');
		expect(waits(html)).toBe(true);
	});

	it('lists every control of the desk, the picture holding the one showing', () => {
		const html = render(DeskExplore, { props: { set: null } }).body;
		const { picture, words } = split(html);
		expect([...new Set(keys(picture, 'data-control'))]).toEqual([DESK_CONTROLS[0].key]);
		expect(keys(words, 'data-key')).toEqual(DESK_CONTROLS.map((d) => d.key).sort());
		expect(words).toContain(DESK_CONTROLS[0].sunday);
		expect(waits(html)).toBe(true);
	});

	it('opens on the control a link names, with no Start first', () => {
		const named = DESK_CONTROLS[3];
		const desk = render(DeskExplore, { props: { set: null, start: named.key } }).body;
		expect(waits(desk)).toBe(false);
		expect(split(desk).words).toContain(named.does);
		const control = PANELS[0].controls.at(-1)!;
		const panel = render(PanelExplore, {
			props: { panel: PANELS[0], checked: true, start: control.id }
		}).body;
		expect(waits(panel)).toBe(false);
		expect(split(panel).words).toContain(control.words.what);
		// The last one leads on to the drill.
		expect(panel).toContain(`/my/learn/panels/${PANELS[0].id}?mode=find`);
	});

	it('asks for a control nobody has, and starts at the beginning', () => {
		const html = render(DeskExplore, { props: { set: null, start: 'no-such-thing' } }).body;
		expect(waits(html)).toBe(true);
		expect(split(html).words).toContain(DESK_CONTROLS[0].does);
	});
});
