// The three-team front door (2026-12-09): the Teams block draws each team as an equal with its
// name, jobs and page link, and the Try form offers a team page's own jobs first, every team's
// jobs (band and choir always among them) on home and /try, and the team asked for by ?team=.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { defaultPage } from '#lib/content/pages/index.js';
import type { TeamsBlock as Teams, TryFormBlock as Try } from '#lib/blocks/types.js';

const state = vi.hoisted(() => ({
	page: {
		url: new URL('https://hub.example/'),
		data: {} as Record<string, unknown>
	}
}));
vi.mock('$app/state', () => state);

const { default: TeamsBlock } = await import('./TeamsBlock.svelte');
const { default: TryFormBlock } = await import('./TryFormBlock.svelte');

const block = <T>(slug: 'home' | 'av' | 'creative' | 'worship', type: string) =>
	defaultPage(slug).blocks.find((b) => b.type === type) as T;
const jobsIn = (html: string) =>
	[...html.matchAll(/name="job" value="([a-z]+)"/g)].map((m) => m[1]).sort();

describe('the Teams block', () => {
	it('draws the three teams with their jobs and a link to each page', () => {
		const html = render(TeamsBlock, { props: { block: block<Teams>('home', 'teams') } }).body;
		for (const href of ['/av', '/creative', '/worship']) expect(html).toContain(`href="${href}"`);
		for (const word of ['AV Team', 'Creative team', 'Worship', 'Sound', 'Photography', 'The choir'])
			expect(html).toContain(word);
		expect(html).toContain('id="teams"');
	});
});

describe('the Try form, scoped by team', () => {
	const form = (slug: 'home' | 'av' | 'creative' | 'worship', url = 'https://hub.example/') => {
		state.page.url = new URL(url);
		return render(TryFormBlock, { props: { block: block<Try>(slug, 'tryForm') } }).body;
	};

	it('offers every team on home without script (band and choir always among them)', () => {
		const jobs = jobsIn(form('home'));
		for (const j of ['sound', 'pp', 'stream', 'cam', 'photo', 'video', 'vocals', 'choir', 'any'])
			expect(jobs).toContain(j);
	});

	it("puts a team page's own jobs first", () => {
		const html = form('worship', 'https://hub.example/worship');
		expect(html.indexOf('value="vocals"')).toBeLessThan(html.indexOf('value="sound"'));
		const av = form('av', 'https://hub.example/av');
		expect(av.indexOf('value="sound"')).toBeLessThan(av.indexOf('value="photo"'));
	});

	it('opens the team ?team= asks for first, and ignores anything else', () => {
		const asked = form('home', 'https://hub.example/try?team=creative');
		expect(asked.indexOf('value="photo"')).toBeLessThan(asked.indexOf('value="sound"'));
		const odd = form('home', 'https://hub.example/try?team=nope');
		expect(odd.indexOf('value="sound"')).toBeLessThan(odd.indexOf('value="photo"'));
	});
});
