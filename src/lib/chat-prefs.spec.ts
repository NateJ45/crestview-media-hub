// Build A1, the pure parts of chat settings and the message bar: the person's choices are merged
// only from known values, mutes end when they say, message formatting is parsed into spans (never
// HTML), quote lines split out, favourites are only shelf or Giphy references, alt words are plain
// and short, and wrapping a selection keeps it selected.
import { describe, expect, it } from 'vitest';
import {
	A2_FEATURES,
	DEFAULT_PREFS,
	KEYBINDS,
	MAX_ALT,
	SECTIONS,
	cleanAlt,
	cleanPrefs,
	formatSpans,
	isFavRef,
	muteUntil,
	muted,
	plainWords,
	quoteLines,
	wrapSelection
} from './chat-prefs';

describe('cleanPrefs', () => {
	it('takes only known keys with allowed values', () => {
		const p = cleanPrefs({
			density: 'compact',
			spacing: 'huge',
			dmFrom: 'leaders',
			roomLevel: 'all',
			dmLevel: 'loud',
			avatars: 'off',
			clock24: true,
			gifAutoplay: 0,
			evil: '<script>'
		});
		expect(p).toEqual({
			...DEFAULT_PREFS,
			density: 'compact',
			dmFrom: 'leaders',
			roomLevel: 'all',
			avatars: false,
			clock24: true,
			gifAutoplay: false
		});
		expect(p).not.toHaveProperty('evil');
	});
	it('keeps what was there when a value is unknown', () => {
		const base = { ...DEFAULT_PREFS, avatars: false };
		expect(cleanPrefs({ avatars: 'maybe' }, base).avatars).toBe(false);
	});
});

describe('mutes', () => {
	const now = new Date('2026-12-06T10:00:00Z');
	it('end when they say', () => {
		expect(muteUntil('1h', now)).toBe('2026-12-06T11:00:00.000Z');
		expect(muteUntil('8h', now)).toBe('2026-12-06T18:00:00.000Z');
		expect(muteUntil('tomorrow', now)).toBe('2026-12-07T08:00:00.000Z');
		expect(muteUntil('forever', now)).toBe('forever');
		expect(muteUntil('off', now)).toBeNull();
		expect(muteUntil('soon', now)).toBeUndefined();
	});
	it('are on only until their time', () => {
		expect(muted('forever', now)).toBe(true);
		expect(muted('2026-12-06T11:00:00.000Z', now)).toBe(true);
		expect(muted('2026-12-06T09:00:00.000Z', now)).toBe(false);
		expect(muted(null, now)).toBe(false);
	});
});

describe('formatSpans', () => {
	it('reads bold, italic, inline code and spoilers as marks, never HTML', () => {
		expect(formatSpans('a **b** *c* `d` ||e||')).toEqual([
			{ v: 'a ' },
			{ v: 'b', bold: true },
			{ v: ' ' },
			{ v: 'c', italic: true },
			{ v: ' ' },
			{ v: 'd', code: true },
			{ v: ' ' },
			{ v: 'e', spoiler: true }
		]);
	});
	it('leaves markup inside code alone, and a tag stays plain text', () => {
		expect(formatSpans('`**x**`')).toEqual([{ v: '**x**', code: true }]);
		const s = formatSpans('<b>hi</b>');
		expect(s.map((x) => x.v).join('')).toBe('<b>hi</b>');
		expect(s.every((x) => !x.bold)).toBe(true);
	});
	it('leaves a lone star as it is', () => {
		expect(
			formatSpans('2 * 3')
				.map((x) => x.v)
				.join('')
		).toBe('2 * 3');
	});
});

describe('quoteLines and plainWords', () => {
	it('splits quote lines from the rest', () => {
		expect(quoteLines('> said\nreply')).toEqual([
			{ quote: true, text: 'said' },
			{ quote: false, text: 'reply' }
		]);
	});
	it('gives a reply line plain words, hiding spoilers and naming GIFs', () => {
		expect(plainWords('**Hi** ||secret|| [gif:g_abcdef12]')).toBe('Hi ▒▒▒ GIF');
	});
});

describe('isFavRef and cleanAlt', () => {
	it('allows only shelf and Giphy references', () => {
		expect(isFavRef('gif:g_abcdef12')).toBe(true);
		expect(isFavRef('gif:../../etc')).toBe(false);
		expect(isFavRef('https://example.com/x.gif')).toBe(false);
		expect(isFavRef(42)).toBe(false);
	});
	it('keeps alt words plain, on one line and short', () => {
		expect(cleanAlt('  A choir\nsinging\u0000 ')).toBe('A choir singing');
		expect(cleanAlt('x'.repeat(MAX_ALT + 50))).toHaveLength(MAX_ALT);
		expect(cleanAlt(7)).toBe('');
	});
});

describe('wrapSelection', () => {
	it('wraps the selected words and keeps them selected', () => {
		expect(wrapSelection('say hi now', 4, 6, '**')).toEqual({
			text: 'say **hi** now',
			start: 6,
			end: 8
		});
	});
});

describe('the settings menu', () => {
	it('has unique keys, a group each and plain words (no em-dashes)', () => {
		const keys = SECTIONS.map((s) => s.key);
		expect(new Set(keys).size).toBe(keys.length);
		for (const s of SECTIONS) {
			expect(['you', 'leaders']).toContain(s.group);
			expect(`${s.label} ${s.lede}`).not.toMatch(/—|coordinator/i);
		}
		for (const k of KEYBINDS) expect(k.does).not.toMatch(/—/);
	});
	it('keeps polls and files off until build A2', () => {
		expect(A2_FEATURES).toEqual({ poll: false, files: false });
	});
});
