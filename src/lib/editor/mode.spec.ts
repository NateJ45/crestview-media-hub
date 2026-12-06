// The focused writing screen's words: save state, shortcuts, quick notes, Page details line.
import { describe, expect, it } from 'vitest';
import {
	GENERIC_NOTES,
	QUICK_NOTES,
	QUICK_NOTES_BY_KIND,
	SAVE_WORDS,
	isApple,
	quickNotesFor,
	saveState,
	shortcut
} from './mode';

describe('saveState', () => {
	it('says Saving while a save is on its way, then Not saved yet or Saved', () => {
		expect(saveState({ dirty: true, submitting: true, isNew: false })).toBe('saving');
		expect(saveState({ dirty: true, submitting: false, isNew: false })).toBe('unsaved');
		expect(saveState({ dirty: false, submitting: false, isNew: false })).toBe('saved');
		expect(saveState({ dirty: false, submitting: false, isNew: true })).toBe('empty');
		expect(SAVE_WORDS.saved).toBe('Saved');
		expect(SAVE_WORDS.saving).toBe('Saving');
		expect(SAVE_WORDS.unsaved).toBe('Not saved yet');
	});
});

describe('shortcuts', () => {
	it('names the right key in words', () => {
		expect(isApple('MacIntel')).toBe(true);
		expect(isApple('iPad')).toBe(true);
		expect(isApple('Win32')).toBe(false);
		expect(shortcut('b', false)).toBe('Ctrl+B');
		expect(shortcut('k', true)).toBe('Cmd+K');
	});
});

describe('quick notes', () => {
	it('keeps quick notes short enough for the history', () => {
		expect(QUICK_NOTES.every((n) => n.length <= 40 && !n.includes('—'))).toBe(true);
	});
});

describe('quick notes by kind', () => {
	const kinds = Object.keys(QUICK_NOTES_BY_KIND) as (keyof typeof QUICK_NOTES_BY_KIND)[];

	it('covers every kind', () => {
		expect(kinds.sort()).toEqual(
			[
				'guide',
				'job',
				'links',
				'glossary',
				'verses',
				'staff',
				'shoot-template',
				'shoot-reminder',
				'social',
				'brand',
				'order',
				'settings',
				'page',
				'checklist',
				'news',
				'email',
				'pack',
				'path',
				'meeting',
				'media'
			].sort()
		);
	});

	it('has 3 to 5 short plain answers for every kind', () => {
		for (const k of kinds) {
			const list = QUICK_NOTES_BY_KIND[k];
			expect(list.length).toBeGreaterThanOrEqual(3);
			expect(list.length).toBeLessThanOrEqual(5);
			expect(list.every((n) => n.length <= 40 && !n.includes('\u2014'))).toBe(true);
			expect(new Set(list).size).toBe(list.length);
		}
	});

	it('keeps the guide list and fits other kinds to their words', () => {
		expect(QUICK_NOTES_BY_KIND.guide).toBe(QUICK_NOTES);
		expect(QUICK_NOTES_BY_KIND.links).toContain('Added a link');
		expect(QUICK_NOTES_BY_KIND.job).not.toContain('Added a link');
	});

	it('falls back to a generic list with no kind', () => {
		expect(quickNotesFor()).toBe(GENERIC_NOTES);
		expect(quickNotesFor('order')).toBe(QUICK_NOTES_BY_KIND.order);
	});
});
