import { describe, expect, it } from 'vitest';
import { CLOSING_BACKDROP, backdropRef, closingDefaults } from './closing';
import { defaultPage } from '#lib/content/pages/index.js';
import { validatePageMeta } from './validate';

describe('closing backdrop', () => {
	it('uses the block own picture, else the default', () => {
		expect(backdropRef({ backdrop: 'media:life-vbs-19' })).toBe('media:life-vbs-19');
		expect(backdropRef({})).toBe(CLOSING_BACKDROP);
		expect(CLOSING_BACKDROP).toMatch(/^media:life-/);
	});
	it('asks the loader for the default once per closing form without one', () => {
		const home = defaultPage('home');
		expect(closingDefaults(home).length).toBe(1);
		const withOwn = structuredClone(home);
		for (const b of withOwn.blocks) if (b.type === 'tryForm') b.backdrop = 'media:life-vbs-19';
		expect(closingDefaults(withOwn)).toEqual([]);
	});
	it('keeps every default page valid with the optional field', () => {
		for (const slug of ['home', 'av', 'creative', 'worship', 'try'] as const)
			expect(validatePageMeta(defaultPage(slug)).ok).toBe(true);
	});
});
