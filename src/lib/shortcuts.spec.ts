import { describe, expect, it } from 'vitest';
import { SHORTCUTS, isTypingTarget, pageKeyFor, shortcutFor, type KeyLike } from './shortcuts';

const key = (k: string, mods: Partial<KeyLike> = {}): KeyLike => ({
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
	it('keeps Ctrl K and drops / and ? when single keys are off', () => {
		const off = { ...idle, single: false };
		expect(shortcutFor(key('/'), off)).toBeNull();
		expect(shortcutFor(key('?', { shiftKey: true }), off)).toBeNull();
		expect(shortcutFor(key('k', { ctrlKey: true }), off)).toBe('search');
	});
	it('ignores other keys, other chords and Alt', () => {
		expect(shortcutFor(key('a'), idle)).toBeNull();
		expect(shortcutFor(key('Escape'), idle)).toBeNull();
		expect(shortcutFor(key('/', { ctrlKey: true }), idle)).toBeNull();
		expect(shortcutFor(key('k', { altKey: true, ctrlKey: true }), idle)).toBeNull();
	});
});

describe('pageKeyFor', () => {
	const keys = [
		{ key: 't', label: 'Add a time', run: () => {} },
		{ key: 'x', label: 'Remove', run: () => {} }
	];
	const hit = (e: KeyLike, ctx: Parameters<typeof shortcutFor>[1] = idle) =>
		pageKeyFor(e, ctx, keys)?.key ?? null;

	it('finds the page key, Caps Lock or not, and nothing else', () => {
		expect(hit(key('t'))).toBe('t');
		expect(hit(key('T'))).toBe('t');
		expect(hit(key('q'))).toBeNull();
		expect(hit(key('Enter'))).toBeNull();
	});
	it('never fires with a modifier key', () => {
		for (const m of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey'] as const)
			expect(hit(key('t', { [m]: true }))).toBeNull();
	});
	it('never fires while typing, with something open over the page, or switched off', () => {
		expect(hit(key('t'), { ...idle, typing: true })).toBeNull();
		expect(hit(key('t'), { ...idle, inDialog: true })).toBeNull();
		expect(hit(key('t'), { ...idle, single: false })).toBeNull();
	});
	it('ignores a held key, a letter being composed and a press already dealt with', () => {
		for (const m of ['repeat', 'isComposing', 'defaultPrevented'] as const)
			expect(hit(key('x', { [m]: true }))).toBeNull();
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
