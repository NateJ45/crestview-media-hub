import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	DEFAULT_TERMS,
	MAX_TERMS,
	defaultTermItems,
	markDoc,
	markTexts,
	resolveTerms,
	splitTerms,
	termAnchor,
	termMatcher,
	toTerms,
	validateTermItems,
	wordsOf,
	type GlossaryTerm,
	type TermItem
} from './glossary.js';
import type { Inline, ParsedDoc } from './editor/types.js';

const t = (id: string, term: string, aliases: string[] = []): GlossaryTerm => ({
	id,
	term,
	aliases,
	short: `What ${term} means.`,
	more: '',
	href: '',
	hrefLabel: ''
});
const TERMS = [t('gain', 'Gain'), t('lt', 'Lower third', ['lower thirds']), t('dca', 'DCA')];
const m = termMatcher(TERMS);
const marked = (pieces: ReturnType<typeof splitTerms>) =>
	pieces.filter((p) => p.term).map((p) => p.text);

describe('splitTerms', () => {
	it('marks whole words only, any case, and keeps the text as written', () => {
		const pieces = splitTerms('Set the gain, not the gainstage or again.', m, new Set());
		expect(marked(pieces)).toEqual(['gain']);
		expect(pieces.map((p) => p.text).join('')).toBe('Set the gain, not the gainstage or again.');
	});

	it('marks only the first use of a term', () => {
		const seen = new Set<string>();
		expect(marked(splitTerms('Gain first. Then gain again.', m, seen))).toEqual(['Gain']);
		expect(marked(splitTerms('More gain.', m, seen))).toEqual([]);
	});

	it('prefers the longest phrase and matches across a line break', () => {
		expect(marked(splitTerms('Add the lower thirds now.', m, new Set()))).toEqual(['lower thirds']);
		expect(marked(splitTerms('a lower\nthird here', m, new Set()))).toEqual(['lower\nthird']);
	});

	it('leaves text alone with no terms', () => {
		expect(splitTerms('Hello', termMatcher([]), new Set())).toEqual([{ text: 'Hello' }]);
	});

	it('treats a regex character in a term as plain text', () => {
		const odd = termMatcher([t('x', 'A+B')]);
		expect(marked(splitTerms('Use A+B or AAB.', odd, new Set()))).toEqual(['A+B']);
	});
});

describe('markDoc', () => {
	const text = (s: string): Inline => ({ t: 'text', text: s });
	const doc: ParsedDoc = {
		headings: [],
		blocks: [
			{ t: 'heading', level: 2, id: 'gain', children: [text('Gain')] },
			{
				t: 'p',
				children: [
					{ t: 'link', href: '/wiki/x', children: [text('gain guide')] },
					text(' then set the '),
					{ t: 'code', text: 'gain' },
					{ t: 'strong', children: [text('gain')] }
				]
			},
			{ t: 'steps', items: [[{ t: 'p', children: [text('Push the DCA up.')] }]] },
			{
				t: 'callout',
				variant: 'tip',
				title: null,
				blocks: [{ t: 'p', children: [text('A DCA.')] }]
			},
			{ t: 'p', children: [text('gain again')] }
		]
	};

	it('skips headings, links, code and steps, and marks each term once in reading order', () => {
		const marks = markDoc(doc, m);
		const all = [...marks.values()].flatMap((p) => marked(p));
		expect(all).toEqual(['gain', 'DCA']);
		// The bold "gain" is the first use outside a heading, link or code.
		const p = doc.blocks[1] as { children: Inline[] };
		const strong = p.children[3] as { children: Inline[] };
		expect(marks.has(strong.children[0])).toBe(true);
	});
});

describe('markTexts', () => {
	it('marks a term once across several strings', () => {
		const out = markTexts(['Check the gain.', 'Still no gain? Use the DCA.'], m);
		expect(out.map(marked)).toEqual([['gain'], ['DCA']]);
	});
});

describe('validateTermItems', () => {
	const item = (o: Partial<TermItem>): TermItem => ({
		id: o.id ?? 'a',
		term: 'Gain',
		aliases: '',
		short: 'A meaning.',
		more: '',
		href: '',
		hrefLabel: '',
		...o
	});

	it('accepts a good list and gives missing ids one', () => {
		const r = validateTermItems([item({ id: '' })]);
		expect(r.ok).toBe(true);
		if (r.ok) expect(r.items[0].id).toBeTruthy();
	});

	it('needs a word and a meaning', () => {
		const r = validateTermItems([item({ term: '', short: '' })]);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(Object.keys(r.problems.a)).toEqual(expect.arrayContaining(['term', 'short']));
	});

	it('refuses a word used by two terms, and unsafe links', () => {
		const r = validateTermItems([
			item({ id: 'a' }),
			item({ id: 'b', term: 'Trim', aliases: 'gain' }),
			item({ id: 'c', term: 'Bad', href: 'javascript:alert(1)' })
		]);
		expect(r.ok).toBe(false);
		if (!r.ok) {
			expect(r.problems.b.aliases).toMatch(/already used/);
			expect(r.problems.c.href).toBeTruthy();
		}
	});

	it('ignores archived terms and refuses an empty list', () => {
		expect(validateTermItems([item({ archived: true })]).ok).toBe(false);
		expect(validateTermItems([item({ id: 'a' }), item({ id: 'b', archived: true })]).ok).toBe(true);
	});
});

describe('reading', () => {
	it('falls back to the defaults for a missing or broken list', () => {
		expect(resolveTerms(undefined)).toEqual(DEFAULT_TERMS);
		expect(resolveTerms({ items: 'nope' })).toEqual(DEFAULT_TERMS);
		expect(DEFAULT_TERMS.length).toBeGreaterThan(0);
	});

	it('ships a built-in list that passes its own checks, with room to add more', () => {
		const items = defaultTermItems();
		const check = validateTermItems(items);
		expect(check.ok ? 'ok' : check.problems).toBe('ok');
		expect(DEFAULT_TERMS).toHaveLength(items.length);
		expect(items.length).toBeGreaterThan(100);
		expect(items.length).toBeLessThanOrEqual(MAX_TERMS - 100);
		for (const i of items) expect(`${i.short} ${i.more}`, i.id).not.toMatch(/—/);
	});

	it('marks the first use of a term in a long body quickly, with the full built-in list', () => {
		const dm = termMatcher(DEFAULT_TERMS);
		const body =
			'Turn the gain up on the pulpit mic, then check the stream mix and the lower third. '.repeat(
				400
			);
		const t0 = performance.now();
		const pieces = splitTerms(body, dm, new Set());
		expect(performance.now() - t0).toBeLessThan(250);
		expect(marked(pieces)).toEqual(['gain', 'stream mix', 'lower third']);
	});

	it('keeps live terms only, sorted A to Z, aliases split', () => {
		const terms = toTerms([
			{ id: 'z', term: 'Zoom', short: 'x', aliases: 'zooms, zoomed' },
			{ id: 'a', term: 'aux', short: 'x' },
			{ id: 'o', term: 'Old', short: 'x', archived: true }
		]);
		expect(terms.map((x) => x.term)).toEqual(['aux', 'Zoom']);
		expect(terms[1].aliases).toEqual(['zooms', 'zoomed']);
	});

	it('lists a term by its name and aliases, lower-cased', () => {
		expect(wordsOf({ term: 'Lower  Third', aliases: 'lower thirds, , Lower Third' })).toEqual([
			'lower third',
			'lower thirds'
		]);
	});

	it('makes a safe anchor', () => {
		expect(termAnchor('lower-third')).toBe('t-lower-third');
		expect(termAnchor('a"b<c')).toBe('t-abc');
	});
});

describe('a page that only reads', () => {
	// Importing `glossary.js` there puts every word and its meaning, about 10 KB, in each service page,
	// guide and lesson: the words already come with the page's data.
	it.each([
		'components/ui/Term.svelte',
		'components/ui/TermText.svelte',
		'components/academy/GlossaryList.svelte',
		'components/panic/PanicCard.svelte',
		'editor/BlockBody.svelte',
		'hub-places.ts',
		'glossary-match.ts'
	])('%s does not carry the whole list', (file) => {
		const code = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
		expect(code).not.toMatch(/from ['"][^'"]*\/(glossary|glossary-terms)\.js['"]/);
	});
});
