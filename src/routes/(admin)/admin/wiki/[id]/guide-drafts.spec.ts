// The guide editor's actions: Save draft and Publish re-check the guide's area for the worship
// leader, Publish needs a note, and a new guide is made as a draft. Placeholder text only.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync('src/routes/(admin)/admin/wiki/[id]/+page.server.ts', 'utf8');

describe('guide editor actions (source guard)', () => {
	it('save and publish share the capability and worship-area checks', () => {
		expect(src).toMatch(
			/async function guarded[\s\S]*requireCan\(locals, 'worship\.guides', url\)/
		);
		expect(src).toMatch(
			/guarded[\s\S]*canEditGuideIn\(locals\.roles, current\.area\)[\s\S]*canEditGuideIn\(locals\.roles, f\.area\)/
		);
		expect(src).toMatch(/save: async[\s\S]*await guarded\([\s\S]*saveDraft\(/);
		expect(src).toMatch(/publish: async[\s\S]*await guarded\([\s\S]*publishPage\(/);
	});
	it('publish asks what changed; saving a draft does not', () => {
		expect(src).toMatch(/publish: async[\s\S]*Say in a few words what you changed/);
		expect(src.split('save: async')[1].split('publish: async')[0]).not.toContain(
			'what you changed'
		);
	});
	it('creates a new guide as a draft', () => {
		expect(src).toMatch(/createPage\([\s\S]*\{ draft: true \}/);
	});
});
