// The social desk lists: defaults are valid, default ids are fixed and unique (post cards store
// ticked step ids), a published valid list wins, and bad, empty or archived input never empties
// a screen. Placeholder content only.
import { describe, expect, it } from 'vitest';
import {
	CHECKLIST_KEYS,
	DEFAULT_SOCIAL_LISTS,
	SOCIAL_LISTS,
	defaultItems,
	readSocialLists,
	validateSocialItems,
	type SocialListKey
} from './social-lists.js';

describe('social list defaults', () => {
	it('has eight lists with unique slugs of the form social-<key>', () => {
		expect(SOCIAL_LISTS).toHaveLength(8);
		expect(new Set(SOCIAL_LISTS.map((l) => l.slug)).size).toBe(8);
		for (const l of SOCIAL_LISTS) expect(l.slug).toBe(`social-${l.key}`);
	});

	it('passes its own validation for every list', () => {
		for (const l of SOCIAL_LISTS) {
			const r = validateSocialItems(l.key, defaultItems(l.key));
			expect(r.ok, l.key).toBe(true);
		}
	});

	it('keeps no em-dashes in any default word', () => {
		for (const l of SOCIAL_LISTS)
			expect(JSON.stringify(defaultItems(l.key)), l.key).not.toContain('\u2014');
	});

	it('gives fixed ids that are unique across every checklist and stable between loads', () => {
		const ids = CHECKLIST_KEYS.flatMap((k) => defaultItems(k).map((i) => i.id));
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids).toEqual(CHECKLIST_KEYS.flatMap((k) => defaultItems(k).map((i) => i.id)));
		expect(defaultItems('reel').map((i) => i.id)).toContain('reel-hook');
		expect(defaultItems('reel').map((i) => i.id)).toContain('reel-captions');
	});

	it('resolves with every checklist non-empty and the other lists filled', () => {
		for (const k of CHECKLIST_KEYS)
			expect(DEFAULT_SOCIAL_LISTS.checklists[k].length, k).toBeGreaterThan(0);
		expect(DEFAULT_SOCIAL_LISTS.hooks.length).toBeGreaterThanOrEqual(8);
		expect(DEFAULT_SOCIAL_LISTS.captions).toHaveLength(3);
		expect(DEFAULT_SOCIAL_LISTS.policy.length).toBeGreaterThanOrEqual(6);
	});
});

describe('reading a stored list', () => {
	const meta = (items: unknown[]) => ({ items });

	it('prefers a published valid list over the default', () => {
		const lists = readSocialLists({
			reel: meta([{ id: 'x1', text: 'Sam checks the sound', hint: '' }])
		});
		expect(lists.checklists.reel).toEqual([{ id: 'x1', text: 'Sam checks the sound', hint: '' }]);
		expect(lists.checklists.carousel).toEqual(DEFAULT_SOCIAL_LISTS.checklists.carousel);
	});

	it('falls back to the default for an invalid, empty or missing list', () => {
		const bad: Partial<Record<SocialListKey, unknown>> = {
			reel: meta([{ id: 'a', text: '' }]),
			carousel: meta([]),
			event: null,
			graphic: { items: 'nope' },
			hooks: meta([{ id: 'h', text: 'x'.repeat(161), fits: 'any' }])
		};
		const lists = readSocialLists(bad);
		expect(lists).toEqual(DEFAULT_SOCIAL_LISTS);
	});

	it('leaves archived items out and keeps the others in order', () => {
		const lists = readSocialLists({
			policy: meta([
				{ id: 'p1', text: 'Be kind', why: '' },
				{ id: 'p2', text: 'Old rule', why: '', archived: true },
				{ id: 'p3', text: 'Ask first', why: 'Pat said so' }
			])
		});
		expect(lists.policy.map((p) => p.id)).toEqual(['p1', 'p3']);
	});

	it('refuses a list with only archived items, and reads a blank fits as any', () => {
		expect(
			validateSocialItems('hooks', [{ id: 'h1', text: 'Hi', fits: 'any', archived: true }]).ok
		).toBe(false);
		const lists = readSocialLists({ hooks: meta([{ id: 'h1', text: 'Hello Jordan', fits: '' }]) });
		expect(lists.hooks).toEqual([{ id: 'h1', text: 'Hello Jordan', fits: 'any' }]);
	});

	it('gives a repeated id a fresh one and keeps text within its limit', () => {
		const r = validateSocialItems('reel', [
			{ id: 'same', text: 'One', hint: '' },
			{ id: 'same', text: 'Two', hint: '' }
		]);
		expect(r.ok && new Set(r.items.map((i) => i.id)).size).toBe(2);
		expect(validateSocialItems('reel', [{ id: 'a', text: 'x'.repeat(121) }]).ok).toBe(false);
	});
});
