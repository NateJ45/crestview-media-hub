// Wiki search: typos, prefixes, weights, snippets. Invented guide text only.
import { describe, expect, it } from 'vitest';
import { buildEntries, editDistance, searchWiki } from './search';

const page = (
	slug: string,
	title: string,
	body: string,
	extra: { summary?: string; symptoms?: string[]; area?: string } = {}
) => ({
	slug,
	title,
	body,
	summary: extra.summary ?? '',
	symptoms: extra.symptoms ?? [],
	area: extra.area ?? 'sound'
});

const pages = [
	page(
		'sound/mics',
		'Wireless microphone',
		'Intro to the pack.\n\n## Batteries\n\nSam changes the microphone batteries every Sunday.\n\n## Pairing\n\nPress sync on the receiver.',
		{ summary: 'Handheld and lapel mics.', symptoms: ['no sound from the mic'] }
	),
	page(
		'sound/desk',
		'Sound desk basics',
		'The desk has faders. Raise the fader slowly. People say the sound is quiet when the fader is low.',
		{ symptoms: ['hum in the speakers'] }
	),
	page(
		'slides/clicker',
		'Slide clicker',
		'Pat holds the clicker. The sound of the click is not a problem.',
		{
			area: 'slides'
		}
	)
];
const entries = buildEntries(pages);

describe('editDistance', () => {
	it('counts inserts, swaps and substitutions', () => {
		expect(editDistance('micropone', 'microphone')).toBe(1);
		expect(editDistance('teh', 'the')).toBe(1);
		expect(editDistance('fader', 'fadar')).toBe(1);
		expect(editDistance('abc', 'xyz')).toBe(3);
	});
});

describe('buildEntries', () => {
	it('makes one entry per page plus one per h2/h3 section', () => {
		const mics = entries.filter((e) => e.slug === 'sound/mics');
		expect(mics.map((e) => e.heading)).toEqual([undefined, 'Batteries', 'Pairing']);
		expect(mics[1].anchor).toBe('batteries');
		expect(mics[0].symptoms).toEqual(['no sound from the mic']);
		expect(mics[0].text).toContain('Handheld and lapel mics.');
		expect(entries.filter((e) => e.slug === 'sound/desk')).toHaveLength(1);
	});
});

describe('searchWiki', () => {
	it('finds "microphone" from the typo "micropone"', () => {
		const hits = searchWiki(entries, 'micropone');
		expect(hits[0].slug).toBe('sound/mics');
		expect(hits.length).toBeGreaterThan(0);
	});

	it('matches a prefix', () => {
		const hits = searchWiki(entries, 'batt');
		expect(hits[0].slug).toBe('sound/mics');
		expect(hits[0].heading).toBe('Batteries');
		expect(hits[0].anchor).toBe('batteries');
	});

	it('does not fuzzy match very short words', () => {
		expect(searchWiki(entries, 'zzz')).toEqual([]);
		expect(searchWiki(entries, 'hu')).toHaveLength(1); // prefix of "hum"
		expect(searchWiki(entries, 'hx')).toEqual([]);
	});

	it('ranks symptoms above body mentions', () => {
		// "sound" is in a symptom on the mics page, in the title of the desk, and in the body of the clicker.
		const hits = searchWiki(entries, 'sound');
		const slugs = hits.map((h) => h.slug);
		expect(slugs.indexOf('sound/mics')).toBeLessThan(slugs.indexOf('slides/clicker'));
		expect(slugs.indexOf('sound/desk')).toBeLessThan(slugs.indexOf('slides/clicker'));
		const byScore = [...hits].sort((a, b) => b.score - a.score);
		expect(hits.map((h) => h.score)).toEqual(byScore.map((h) => h.score));
	});

	it('needs every word to match somewhere in the entry', () => {
		expect(searchWiki(entries, 'microphone batteries')[0].heading).toBe('Batteries');
		expect(searchWiki(entries, 'microphone clicker')).toEqual([]);
		expect(searchWiki(entries, '')).toEqual([]);
		expect(searchWiki(entries, '   !! ')).toEqual([]);
	});

	it('shows a snippet around the match with marks that stay in range', () => {
		const long = page(
			'sound/long',
			'Long page',
			`${'Filler words about nothing much. '.repeat(12)}The rare gremlin lives here. ${'More filler text follows. '.repeat(12)}`
		);
		const hits = searchWiki(buildEntries([long]), 'gremlin');
		expect(hits).toHaveLength(1);
		const h = hits[0];
		expect(h.snippet.length).toBeLessThan(200);
		expect(h.snippet).toContain('gremlin');
		expect(h.marks).toHaveLength(1);
		const [s, e] = h.marks[0];
		expect(h.snippet.slice(s, e)).toBe('gremlin');
		for (const [a, b] of h.marks) {
			expect(a).toBeGreaterThanOrEqual(0);
			expect(b).toBeLessThanOrEqual(h.snippet.length);
			expect(a).toBeLessThan(b);
		}
	});

	it('marks a typo match on the word it matched', () => {
		const h = searchWiki(entries, 'batteris')[0];
		const [s, e] = h.marks[0];
		expect(h.snippet.slice(s, e).toLowerCase()).toBe('batteries');
	});

	it('marks a two-letter word only where it appears whole', () => {
		const p = page(
			'sound/no',
			'No hum',
			'There is no hum. Nobody hears nothing now. Check the fader.'
		);
		const h = searchWiki(buildEntries([p]), 'no hum fader')[0];
		const marked = h.marks.map(([a, b]) => h.snippet.slice(a, b).toLowerCase());
		expect(marked).toContain('no');
		expect(marked).toContain('hum');
		expect(marked).not.toContain('nobody');
		expect(marked).not.toContain('nothing');
		expect(marked).not.toContain('now');
	});

	it('limits results and takes at most two hits from one page', () => {
		const many = page(
			'sound/many',
			'Fader tips',
			['## A', 'fader one', '## B', 'fader two', '## C', 'fader three'].join('\n\n')
		);
		const hits = searchWiki(buildEntries([many]), 'fader');
		expect(hits).toHaveLength(2);
		expect(searchWiki(entries, 'sound', 1)).toHaveLength(1);
	});
});
