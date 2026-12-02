// The social desk lists: defaults are valid, default ids are fixed and unique (post cards store
// ticked step ids), a published valid list wins, and bad, empty or archived input never empties
// a screen. Placeholder content only.
import { describe, expect, it } from 'vitest';
import {
	CHECKLIST_KEYS,
	DEFAULT_SOCIAL_LISTS,
	DRAWING_KINDS,
	FORMAT_FITS,
	SOCIAL_LISTS,
	defaultItems,
	readSocialLists,
	shotListOf,
	validateSocialItems,
	type SocialListKey
} from './social-lists.js';

describe('social list defaults', () => {
	it('has eleven lists with unique slugs of the form social-<key>', () => {
		expect(SOCIAL_LISTS).toHaveLength(11);
		expect(new Set(SOCIAL_LISTS.map((l) => l.slug)).size).toBe(11);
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

describe('the format library and the playbook', () => {
	const FORMAT_IDS = [
		'fmt-photo-dump',
		'fmt-encouragement',
		'fmt-spotlight',
		'fmt-scripture-loop',
		'fmt-worship-crowd',
		'fmt-event-carousel',
		'fmt-sermon-clip',
		'fmt-greeter-chat'
	];

	it('keeps the fixed format ids, each with a valid kind, drawing, recipe and shots', () => {
		const { formats } = DEFAULT_SOCIAL_LISTS;
		expect(formats.map((f) => f.id)).toEqual(FORMAT_IDS);
		for (const f of formats) {
			expect(FORMAT_FITS as readonly string[], f.id).toContain(f.fits);
			expect(DRAWING_KINDS as readonly string[], f.id).toContain(f.drawing);
			expect(f.recipe.length, f.id).toBeGreaterThan(20);
			expect(f.shots.length, f.id).toBeGreaterThan(1);
		}
		expect(new Set(formats.map((f) => f.drawing)).size).toBe(DRAWING_KINDS.length);
	});

	it('keeps the fixed audience and voice ids', () => {
		expect(DEFAULT_SOCIAL_LISTS.audiences.map((a) => a.id)).toEqual([
			'aud-congregation',
			'aud-strangers',
			'aud-neighbours'
		]);
		expect(DEFAULT_SOCIAL_LISTS.voice.map((v) => v.id)).toEqual([
			'voice-plain',
			'voice-warm',
			'voice-life',
			'voice-one',
			'voice-next',
			'voice-dignity'
		]);
	});

	it('splits a typed shot list one per line and drops bullets and blanks', () => {
		const lists = readSocialLists({
			formats: {
				items: [
					{
						id: 'f1',
						title: 'Sam test',
						fits: 'clip',
						drawing: 'slides',
						recipe: 'A short recipe.',
						shots: '- First shot\n\n2. Second shot\r\nThird shot'
					}
				]
			}
		});
		expect(lists.formats[0].shots).toEqual(['First shot', 'Second shot', 'Third shot']);
		expect(shotListOf(lists.formats, 'f1')).toHaveLength(3);
		expect(shotListOf(lists.formats, 'nope')).toEqual([]);
		expect(shotListOf(lists.formats, null)).toEqual([]);
	});

	it('drops archived formats from the screens', () => {
		const lists = readSocialLists({
			formats: {
				items: [
					{ id: 'a', title: 'A', fits: 'clip', drawing: 'slides', recipe: 'Recipe.', shots: '' },
					{
						id: 'b',
						title: 'B',
						fits: 'clip',
						drawing: 'slides',
						recipe: 'Recipe.',
						archived: true
					}
				]
			}
		});
		expect(lists.formats.map((f) => f.id)).toEqual(['a']);
	});

	it('reads the default library when a stored fit or drawing is not one we know', () => {
		const lists = readSocialLists({
			formats: {
				items: [{ id: 'a', title: 'A', fits: 'zzz', drawing: 'zzz', recipe: 'Recipe.', shots: '' }]
			}
		});
		expect(lists.formats).toEqual(DEFAULT_SOCIAL_LISTS.formats);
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
