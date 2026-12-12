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
	blocksOf,
	formatSpans,
	isFavRef,
	linkSelection,
	pastedUrl,
	prefixLines,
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
			enterNewLine: 'on',
			evil: '<script>'
		});
		expect(p).toEqual({
			...DEFAULT_PREFS,
			density: 'compact',
			dmFrom: 'leaders',
			roomLevel: 'all',
			avatars: false,
			clock24: true,
			gifAutoplay: false,
			enterNewLine: true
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
		expect(muteUntil('15m', now)).toBe('2026-12-06T10:15:00.000Z');
		expect(muteUntil('1h', now)).toBe('2026-12-06T11:00:00.000Z');
		expect(muteUntil('8h', now)).toBe('2026-12-06T18:00:00.000Z');
		expect(muteUntil('24h', now)).toBe('2026-12-07T10:00:00.000Z');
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

describe('the newer marks', () => {
	it('reads ~~strike~~ and [words](https://link), nothing unsafe', () => {
		expect(formatSpans('a ~~b~~ c')).toEqual([{ v: 'a ' }, { v: 'b', strike: true }, { v: ' c' }]);
		expect(formatSpans('see [the guide](https://example.test/x) now')).toEqual([
			{ v: 'see ' },
			{ v: 'the guide', href: 'https://example.test/x' },
			{ v: ' now' }
		]);
		// An address safeHref refuses (or that is not http) stays as typed.
		const bad = formatSpans('[x](javascript:alert(1)) [y](ftp://z.test)');
		expect(bad.every((s) => !s.href)).toBe(true);
		expect(bad.map((s) => s.v).join('')).toContain('[x](javascript');
	});
	it('keeps a mark inside a link label plain and a lone tilde as typed', () => {
		expect(
			formatSpans('~ 5 ~')
				.map((s) => s.v)
				.join('')
		).toBe('~ 5 ~');
	});
});

describe('blocksOf', () => {
	it('cuts a fenced code block, bullet and numbered lists and quotes', () => {
		const b = blocksOf(
			'hi\n```\nlet a = 1;\n**x**\n```\n- one\n- two\n1. first\n2. second\n> said'
		);
		expect(b).toEqual([
			{ k: 'lines', lines: [{ quote: false, text: 'hi' }] },
			{ k: 'code', text: 'let a = 1;\n**x**' },
			{ k: 'ul', items: ['one', 'two'] },
			{ k: 'ol', items: ['first', 'second'] },
			{ k: 'lines', lines: [{ quote: true, text: 'said' }] }
		]);
	});
	it('leaves an unclosed fence and a star followed by words as plain lines', () => {
		expect(blocksOf('```\nno end')).toEqual([
			{
				k: 'lines',
				lines: [
					{ quote: false, text: '```' },
					{ quote: false, text: 'no end' }
				]
			}
		]);
		expect(blocksOf('*not a list*')).toEqual([
			{ k: 'lines', lines: [{ quote: false, text: '*not a list*' }] }
		]);
	});
	it('reads code, lists and room links in plain previews', () => {
		expect(plainWords('```\nrun it\n```\n- a\n- b see [room:team:av]')).toBe(
			'run it a b see #room'
		);
	});
});

describe('composer helpers', () => {
	it('wraps selected words as a link only for one safe web address', () => {
		expect(pastedUrl(' https://example.test/a ')).toBe('https://example.test/a');
		expect(pastedUrl('javascript:alert(1)')).toBeNull();
		expect(pastedUrl('two words https://x.test')).toBeNull();
		expect(linkSelection('read the guide now', 5, 14, 'https://x.test')).toEqual({
			text: 'read [the guide](https://x.test) now',
			start: 32,
			end: 32
		});
	});
	it('starts and takes off lists and quotes on every touched line', () => {
		const a = prefixLines('one\ntwo', 0, 7, 'ul');
		expect(a.text).toBe('- one\n- two');
		expect(prefixLines(a.text, 0, a.text.length, 'ul').text).toBe('one\ntwo');
		expect(prefixLines('one\ntwo', 0, 7, 'ol').text).toBe('1. one\n2. two');
		expect(prefixLines('one', 0, 0, 'quote').text).toBe('> one');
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
	it('has polls and files on since build A2', () => {
		expect(A2_FEATURES).toEqual({ poll: true, files: true });
	});
});
