import { describe, expect, it } from 'vitest';
import { DEFAULT_PRIVACY, privacyBlocks } from './privacy.js';
import { GIST_MAX, headingSlug, privacyOutline } from './privacy-outline.js';

const outline = (body: string) => privacyOutline(privacyBlocks(body));

describe('privacy outline', () => {
	it('makes a plain slug from a heading', () => {
		expect(headingSlug('What the hub keeps')).toBe('what-the-hub-keeps');
		expect(headingSlug('  Under 18s!  ')).toBe('under-18s');
		expect(headingSlug('???')).toBe('section');
	});

	it('gives every heading an id of its own, even when two read the same', () => {
		const o = outline('## Same\n\nOne.\n\n## Same\n\nTwo.\n\n## Other\n\nThree.');
		const ids = o.contents.map((c) => c.id);
		expect(ids).toEqual(['p-same', 'p-same-2', 'p-other']);
		expect(new Set(ids).size).toBe(ids.length);
		expect(o.blocks.filter((b) => b.kind === 'heading').map((b) => b.id)).toEqual(ids);
	});

	it('draws no contents with fewer than three headings', () => {
		expect(outline('## One\n\nWords.\n\n## Two\n\nWords.').contents).toEqual([]);
		expect(outline('## One\n\nA.\n\n## Two\n\nB.\n\n## Three\n\nC.').contents).toHaveLength(3);
	});

	it('marks a short opening paragraph as the gist, and only that one', () => {
		const o = outline('A short opening. Two sentences.\n\nMore words.\n\n## Then\n\nBody.');
		expect(o.blocks[0].gist).toBe(true);
		expect(o.blocks.filter((b) => b.gist)).toHaveLength(1);
	});

	it('draws no gist for a long opening, or when the page opens with a heading', () => {
		expect(outline(`${'word '.repeat(GIST_MAX / 5 + 1)}\n\n## Then\n\nBody.`).blocks[0].gist).toBe(
			undefined
		);
		expect(outline('## First\n\nShort.').blocks.some((b) => b.gist)).toBe(false);
	});

	it('draws no gist for three sentences, however short', () => {
		expect(outline('One. Two. Three.\n\n## Then\n\nBody.').blocks[0].gist).toBe(undefined);
		expect(outline('One. Two!\n\n## Then\n\nBody.').blocks[0].gist).toBe(true);
	});

	it('leaves the code default without a gist (its opening is long) and with contents', () => {
		const o = outline(DEFAULT_PRIVACY.body);
		expect(o.blocks.some((b) => b.gist)).toBe(false);
		expect(o.contents.length).toBeGreaterThanOrEqual(3);
	});
});
