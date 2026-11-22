// The focused writing screen's words: save state, shortcuts, quick notes, Page details line.
import { describe, expect, it } from 'vitest';
import { QUICK_NOTES, SAVE_WORDS, isApple, saveState, shortcut } from './mode';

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
