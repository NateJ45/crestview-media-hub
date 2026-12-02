import { describe, expect, it } from 'vitest';
import { SHORTCUTS, isTypingTarget, shortcutFor } from './shortcuts';

const key = (
	k: string,
	mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}
) => ({
	key: k,
	ctrlKey: false,
	metaKey: false,
	altKey: false,
	...mods
});
const idle = { typing: false, inDialog: false };

describe('shortcutFor', () => {
	it('maps / and Ctrl or Cmd + K to search, ? to help', () => {
		expect(shortcutFor(key('/'), idle)).toBe('search');
		expect(shortcutFor(key('k', { ctrlKey: true }), idle)).toBe('search');
		expect(shortcutFor(key('K', { metaKey: true }), idle)).toBe('search');
		expect(shortcutFor(key('?'), idle)).toBe('help');
	});
	it('never fires a bare shortcut while typing in a field or inside a dialog', () => {
		expect(shortcutFor(key('/'), { typing: true, inDialog: false })).toBeNull();
		expect(shortcutFor(key('?'), { typing: true, inDialog: false })).toBeNull();
		expect(shortcutFor(key('?'), { typing: false, inDialog: true })).toBeNull();
		expect(shortcutFor(key('/'), { typing: false, inDialog: true })).toBeNull();
	});
	it('still lets Ctrl or Cmd + K open search from a field', () => {
		expect(shortcutFor(key('k', { ctrlKey: true }), { typing: true, inDialog: false })).toBe(
			'search'
		);
	});
	it('maps J and K to the next and previous record, never while typing or with Ctrl', () => {
		expect(shortcutFor(key('j'), idle)).toBe('next');
		expect(shortcutFor(key('k'), idle)).toBe('prev');
		expect(shortcutFor(key('j'), { typing: true, inDialog: false })).toBeNull();
		expect(shortcutFor(key('k'), { typing: false, inDialog: true })).toBeNull();
		expect(shortcutFor(key('k', { ctrlKey: true }), idle)).toBe('search');
	});
	it('ignores other keys, other chords and Alt', () => {
		expect(shortcutFor(key('a'), idle)).toBeNull();
		expect(shortcutFor(key('Escape'), idle)).toBeNull();
		expect(shortcutFor(key('/', { ctrlKey: true }), idle)).toBeNull();
		expect(shortcutFor(key('k', { altKey: true, ctrlKey: true }), idle)).toBeNull();
	});
});

describe('isTypingTarget', () => {
	it('is true for fields and editable content only', () => {
		expect(isTypingTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
		expect(isTypingTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
		expect(isTypingTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true);
		expect(
			isTypingTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)
		).toBe(true);
		expect(isTypingTarget({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(false);
		expect(isTypingTarget(null)).toBe(false);
	});
});

describe('SHORTCUTS', () => {
	it('lists each id once, with key caps and a label', () => {
		const ids = SHORTCUTS.map((s) => s.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const s of SHORTCUTS) {
			expect(s.label.length).toBeGreaterThan(0);
			expect(s.keys.length).toBeGreaterThan(0);
		}
	});
});
