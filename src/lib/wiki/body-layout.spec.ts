// Gallery grouping and callout titles. Invented content only.
import { describe, expect, it } from 'vitest';
import { calloutTitle, layoutBlocks } from './body-layout';
import type { Block } from './types';

const img = (n: number): Block => ({ t: 'image', src: `/wiki/asset/${n}`, alt: `Picture ${n}` });
const para: Block = { t: 'p', children: [{ t: 'text', text: 'Words' }] };

describe('layoutBlocks', () => {
	it('groups pictures that follow each other and keeps first indexes', () => {
		const out = layoutBlocks([para, img(1), img(2), img(3), para, img(4)]);
		expect(out.map((o) => o.kind)).toEqual(['block', 'gallery', 'block', 'gallery']);
		const g = out[1];
		expect(g.kind === 'gallery' ? g.images.map((i) => i.index) : []).toEqual([1, 2, 3]);
		expect(out[2].index).toBe(4);
		const last = out[3];
		expect(last.kind === 'gallery' ? last.images : []).toHaveLength(1);
	});
	it('leaves a guide with no pictures alone', () => {
		expect(layoutBlocks([para, para]).map((o) => o.index)).toEqual([0, 1]);
	});
});

describe('calloutTitle', () => {
	it('drops a title that repeats the label', () => {
		expect(calloutTitle('fix', 'If this goes wrong')).toBeNull();
		expect(calloutTitle('fix', 'If this goes wrong:')).toBeNull();
		expect(calloutTitle('tip', 'tip')).toBeNull();
	});
	it('keeps a real title', () => {
		expect(calloutTitle('warning', 'Never touch the Master switch')).toBe(
			'Never touch the Master switch'
		);
		expect(calloutTitle('note', null)).toBeNull();
	});
});
