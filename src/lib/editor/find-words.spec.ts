// "Edit these words": what counts as the same words, and where they lead.
import { describe, expect, it } from 'vitest';
import { findOnPages, wordsHome } from '#lib/blocks/find.js';
import { editHref, pickedWords } from '#lib/components/site/helpers.js';
import { defaultPage } from '#lib/content/pages/index.js';
import { applyJobWording } from '#lib/job-wording.js';
import { asRead } from './find-words.js';

describe('asRead', () => {
	it('reads past case, curly quotes and line breaks', () => {
		expect(asRead('You\u2019ll  sit\nbeside \u201cSomeone\u201d')).toBe(
			'you\'ll sit beside "someone"'
		);
	});
});

describe('pickedWords', () => {
	it('keeps the first line that says something, cut to 80 letters', () => {
		expect(pickedWords('\n  Try a   Sunday \n and more')).toBe('Try a Sunday');
		expect(pickedWords('a'.repeat(200))).toHaveLength(80);
		expect(pickedWords(' \n ')).toBe('');
	});
});

describe('editHref', () => {
	it('opens the page editor on a section and on the words', () => {
		expect(editHref('home')).toBe('/admin/pages/home?from=site');
		expect(editHref('av', 'jobs', 'Help wanted & more')).toBe(
			'/admin/pages/av?from=site&section=jobs&words=Help+wanted+%26+more'
		);
	});
});

describe('wordsHome', () => {
	const av = defaultPage('av');
	const deck = av.blocks.find((b) => b.type === 'controlRoom')!;
	const sound = deck.type === 'controlRoom' ? deck.jobs.find((j) => j.key === 'sound')! : null;
	it("sends a job's words to that job's own editor", () => {
		expect(wordsHome(av, deck.id, sound!.text.slice(0, 40))).toBe('/admin/content/jobs/sound');
	});
	it("leaves the page's own words in the page editor", () => {
		expect(wordsHome(av, deck.id, 'words that are on no job')).toBeNull();
		expect(wordsHome(av, 'nowhere', sound!.text)).toBeNull();
	});
});

describe('findOnPages', () => {
	const pages = (['home', 'av', 'learn'] as const).map((slug) => ({
		slug,
		label: slug,
		meta: defaultPage(slug)
	}));
	it('finds a phrase past its curly quotes and opens the editor on its field', () => {
		const { hits } = findOnPages(pages, 'do i need experience');
		expect(hits[0]).toMatchObject({ page: 'home', section: 'Questions' });
		expect(hits[0].href).toBe('/admin/pages/home?section=questions&words=do+i+need+experience');
	});
	it('takes words in any order, and sends a job to its own editor once', () => {
		const sound = defaultPage('av').blocks.find((b) => b.type === 'controlRoom')!;
		const text = sound.type === 'controlRoom' ? sound.jobs[0].text : '';
		const [one, two] = text.match(/[a-z]{6,}/g)!.slice(0, 2);
		const { hits } = findOnPages(pages, `${two} ${one}`);
		const jobs = hits.filter((h) => h.href.startsWith('/admin/content/jobs/'));
		expect(jobs).toHaveLength(1);
		expect(text.toLowerCase()).toContain(
			new URLSearchParams(jobs[0].href.split('?')[1]).get('words')
		);
	});
	it('says how many more there are, and waits for three letters', () => {
		const { hits, more } = findOnPages(pages, 'the');
		expect(hits).toHaveLength(8);
		expect(more).toBeGreaterThan(0);
		expect(findOnPages(pages, 'th').hits).toEqual([]);
	});
	it('cuts long words at a space, around what was typed', () => {
		const long = `${'word '.repeat(60)}needle ${'word '.repeat(60)}`;
		const meta = defaultPage('home');
		const blocks = [
			{ id: 'x', type: 'text', variant: 'tint', text: long } as (typeof meta.blocks)[0]
		];
		const { hits } = findOnPages(
			[{ slug: 'home', label: 'Home', meta: { ...meta, blocks } }],
			'needle'
		);
		expect(hits[0].text).toMatch(/^… word.* needle .*word …$/);
		expect(hits[0].text.length).toBeLessThan(120);
	});
});

describe('a job just added to a page', () => {
	it("says the code's words until somebody writes their own", () => {
		const av = defaultPage('av');
		const blocks = av.blocks.map((b) =>
			b.type === 'controlRoom' ? { ...b, jobs: [{ ...b.jobs[0], text: '', time: '', cta: '' }] } : b
		);
		const out = applyJobWording({ ...av, blocks }, {}).blocks.find((b) => b.type === 'controlRoom');
		const first = av.blocks.find((b) => b.type === 'controlRoom');
		if (out?.type !== 'controlRoom' || first?.type !== 'controlRoom') throw new Error('no deck');
		expect(out.jobs[0].text).not.toBe('');
		expect(out.jobs[0].time).not.toBe('');
		expect(applyJobWording(av, {})).toBe(av);
	});
});
