// The sermon clip picker's pure rules: times, the clip and sermon forms, the jump link and
// the calm OK words. Placeholder links and lines throughout.
import { describe, expect, it } from 'vitest';
import {
	canJump,
	cleanClip,
	cleanSermon,
	formatTime,
	lengthWords,
	linkAt,
	okLamp,
	parseTime,
	rangeWords,
	titleFromHook
} from './social-clips';

describe('times', () => {
	it('reads m:ss, h:mm:ss and plain seconds', () => {
		expect(parseTime('12:34')).toBe(754);
		expect(parseTime(' 0:05 ')).toBe(5);
		expect(parseTime('1:02:03')).toBe(3723);
		expect(parseTime('95')).toBe(95);
	});
	it('refuses things that are not times', () => {
		for (const bad of ['', 'abc', '12:7', '1:75', '1:61:00', '-5', '1.5', '12:34:56:78', '::'])
			expect(parseTime(bad), bad).toBeNull();
		expect(parseTime(undefined)).toBeNull();
	});
	it('formats a time with an hour only when there is one', () => {
		expect(formatTime(754)).toBe('12:34');
		expect(formatTime(5)).toBe('0:05');
		expect(formatTime(3723)).toBe('1:02:03');
		expect(rangeWords(754, 790)).toBe('12:34 to 13:10');
	});
	it('says a length in words', () => {
		expect(lengthWords(1)).toBe('1 second');
		expect(lengthWords(36)).toBe('36 seconds');
		expect(lengthWords(60)).toBe('1 minute');
		expect(lengthWords(65)).toBe('1 minute 5 seconds');
	});
});

describe('cleanClip', () => {
	const ok = { start: '12:34', end: '13:10', hook: ' A line   that hooks ', note: '' };
	it('accepts a good mark and tidies the words', () => {
		expect(cleanClip(ok)).toEqual({
			ok: true,
			value: { start: 754, end: 790, hook: 'A line that hooks', note: '' }
		});
	});
	it('needs a start, an end and an end after the start', () => {
		expect(cleanClip({ ...ok, start: '' })).toEqual({ ok: false, problem: 'start' });
		expect(cleanClip({ ...ok, end: 'later' })).toEqual({ ok: false, problem: 'end' });
		expect(cleanClip({ ...ok, end: '12:34' })).toEqual({ ok: false, problem: 'order' });
		expect(cleanClip({ ...ok, end: '12:00' })).toEqual({ ok: false, problem: 'order' });
	});
	it('keeps a clip between 1 and 180 seconds', () => {
		expect(cleanClip({ ...ok, end: '12:35' }).ok).toBe(true);
		expect(cleanClip({ ...ok, end: '15:34' }).ok).toBe(true);
		expect(cleanClip({ ...ok, end: '15:35' })).toEqual({ ok: false, problem: 'long' });
	});
	it('needs a hook of up to 160 letters and a note of up to 300', () => {
		expect(cleanClip({ ...ok, hook: '  ' })).toEqual({ ok: false, problem: 'hook' });
		expect(cleanClip({ ...ok, hook: 'x'.repeat(160) }).ok).toBe(true);
		expect(cleanClip({ ...ok, hook: 'x'.repeat(161) })).toEqual({ ok: false, problem: 'hook' });
		expect(cleanClip({ ...ok, note: 'n'.repeat(300) }).ok).toBe(true);
		expect(cleanClip({ ...ok, note: 'n'.repeat(301) })).toEqual({ ok: false, problem: 'note' });
	});
});

describe('cleanSermon', () => {
	it('takes an https link and an optional title', () => {
		expect(
			cleanSermon({ link: ' https://www.youtube.com/watch?v=placeholder0 ', title: ' A  title ' })
		).toEqual({
			ok: true,
			value: { link: 'https://www.youtube.com/watch?v=placeholder0', title: 'A title' }
		});
		expect(cleanSermon({ link: 'https://stream.example/live/1' }).ok).toBe(true);
	});
	it('refuses anything but https, and long words', () => {
		for (const link of [
			'',
			'http://stream.example/1',
			'javascript:alert(1)',
			'ftp://x.example',
			'stream.example/1',
			'https://',
			`https://stream.example/${'a'.repeat(500)}`
		])
			expect(cleanSermon({ link }), link).toEqual({ ok: false, problem: 'link' });
		expect(cleanSermon({ link: 'https://stream.example/1', title: 't'.repeat(121) })).toEqual({
			ok: false,
			problem: 'title'
		});
	});
});

describe('linkAt', () => {
	it('adds the time to YouTube links only', () => {
		expect(linkAt('https://www.youtube.com/watch?v=placeholder0', 754)).toBe(
			'https://www.youtube.com/watch?v=placeholder0&t=754'
		);
		expect(linkAt('https://youtu.be/placeholder0', 5)).toBe('https://youtu.be/placeholder0?t=5');
		expect(linkAt('https://www.youtube.com/watch?v=x&t=9', 20)).toBe(
			'https://www.youtube.com/watch?v=x&t=20'
		);
	});
	it('leaves any other link, or a broken one, as it was', () => {
		expect(linkAt('https://stream.example/live/1', 754)).toBe('https://stream.example/live/1');
		expect(linkAt('https://notyoutube.com/watch', 5)).toBe('https://notyoutube.com/watch');
		expect(linkAt('not a link', 5)).toBe('not a link');
		expect(canJump('https://youtu.be/x')).toBe(true);
		expect(canJump('https://stream.example/1')).toBe(false);
	});
});

describe('words', () => {
	it('shows the OK as a lamp with a word, never red', () => {
		expect(okLamp(true)).toEqual({ tone: 'ok', words: 'Preacher OK' });
		expect(okLamp(false)).toEqual({ tone: 'neutral', words: "Waiting for the preacher's OK" });
	});
	it('trims a hook to a post title', () => {
		expect(titleFromHook('  Short   line ')).toBe('Short line');
		const t = titleFromHook('word '.repeat(60));
		expect(t.length).toBeLessThanOrEqual(120);
		expect(t.endsWith('...')).toBe(true);
	});
});
