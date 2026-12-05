// The Subsplash rules: switched on only with keys AND the Hub setting, and only safe, plain
// items reach the page. Placeholder titles and example addresses only.
import { describe, expect, it } from 'vitest';
import {
	cleanLiveTimes,
	cleanSermon,
	cleanSermons,
	isSubsplashUrl,
	LIVE_MAX,
	plainWords,
	SERMONS_MAX,
	subsplashKeysSet,
	subsplashOn
} from './subsplash';

const KEYS = { SUBSPLASH_CLIENT_ID: 'id', SUBSPLASH_CLIENT_SECRET: 'secret' };
const sermon = (n: number, extra: Record<string, unknown> = {}) => ({
	id: `s${n}`,
	title: `Placeholder sermon ${n}`,
	date: `2026-11-${String(n).padStart(2, '0')}`,
	thumb: `https://images.subsplash.com/p${n}.jpg`,
	href: `https://subsplash.com/u/example/media/mi/s${n}`,
	...extra
});

describe('subsplashOn', () => {
	it('needs both keys and the Hub setting', () => {
		expect(subsplashKeysSet({})).toBe(false);
		expect(subsplashKeysSet({ SUBSPLASH_CLIENT_ID: 'id', SUBSPLASH_CLIENT_SECRET: ' ' })).toBe(
			false
		);
		expect(subsplashKeysSet(KEYS)).toBe(true);
		expect(subsplashOn(KEYS, { subsplashFeed: false })).toBe(false);
		expect(subsplashOn(KEYS, null)).toBe(false);
		expect(subsplashOn({}, { subsplashFeed: true })).toBe(false);
		expect(subsplashOn(KEYS, { subsplashFeed: true })).toBe(true);
	});
});

describe('isSubsplashUrl', () => {
	it('allows https on subsplash.com and its subdomains only', () => {
		expect(isSubsplashUrl('https://subsplash.com/u/example/media')).toBe(true);
		expect(isSubsplashUrl('https://images.subsplash.com/a.jpg')).toBe(true);
		for (const bad of [
			'http://subsplash.com/x',
			'https://subsplash.com.evil.test/x',
			'https://evilsubsplash.com/x',
			'https://user:pw@subsplash.com/x',
			'https://subsplash.com:8443/x',
			'javascript:alert(1)',
			'//subsplash.com/x',
			42,
			null
		])
			expect(isSubsplashUrl(bad)).toBe(false);
	});
});

describe('cleaning items', () => {
	it('keeps a good sermon, drops an unsafe picture, refuses an unsafe link', () => {
		expect(cleanSermon(sermon(1))).toEqual(sermon(1));
		expect(cleanSermon(sermon(1, { thumb: 'https://evil.test/a.jpg' }))?.thumb).toBeNull();
		expect(cleanSermon(sermon(1, { href: 'https://evil.test/' }))).toBeNull();
		expect(cleanSermon(sermon(1, { date: '30/11/2026' }))).toBeNull();
		expect(cleanSermon(sermon(1, { id: 'has space' }))).toBeNull();
		expect(cleanSermon(sermon(1, { title: '   ' }))).toBeNull();
	});
	it('makes titles plain words', () => {
		expect(plainWords('  A\u0000 title\n\twith  gaps ')).toBe('A title with gaps');
		expect(plainWords('x'.repeat(200)).length).toBe(120);
		expect(plainWords('<b>bold</b>')).toBe('<b>bold</b>'); // drawn as text, never as HTML
	});
	it('sorts sermons newest first, without repeats, up to the most', () => {
		const list = [
			sermon(3),
			sermon(9),
			sermon(3),
			...Array.from({ length: 8 }, (_, i) => sermon(10 + i))
		];
		const out = cleanSermons(list);
		expect(out).toHaveLength(SERMONS_MAX);
		expect(out[0].id).toBe('s17');
		expect(new Set(out.map((s) => s.id)).size).toBe(out.length);
		expect(cleanSermons('nope')).toEqual([]);
	});
	it('keeps only live times still to start, soonest first', () => {
		const now = new Date('2026-12-04T12:00:00Z');
		const out = cleanLiveTimes(
			[
				{ id: 'past', title: 'Old', startsAt: '2026-12-01T14:00:00Z' },
				{ id: 'b', title: 'Later', startsAt: '2026-12-13T14:00:00Z' },
				{ id: 'a', title: '', startsAt: '2026-12-06T14:00:00Z' },
				{ id: 'bad', title: 'No time', startsAt: 'soon' }
			],
			now
		);
		expect(out.map((l) => l.id)).toEqual(['a', 'b']);
		expect(out[0].title).toBe('Live stream');
		expect(LIVE_MAX).toBeGreaterThan(0);
	});
});
