// The NIV fetch against a fake API.Bible: no real request, no real key, placeholder words only.
import { beforeEach, describe, expect, it } from 'vitest';
import { NIV_CREDIT, type Verse } from '#lib/daily-verse.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	bibleApiOn,
	cachedVerse,
	cleanText,
	refreshVerseCache,
	reportVerseView,
	withFetchedWords
} from './bible-api';

const KEY = 'test-key';
const at = (iso: string) => new Date(iso);
const listVerse: Verse = {
	id: 'col',
	ref: 'Colossians 3:23-24',
	text: 'List wording.',
	version: 'BSB',
	credit: ''
};

function fakeApi(opts: { fail?: boolean; long?: boolean } = {}) {
	const calls: string[] = [];
	const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = String(input);
		calls.push(url);
		const headers = new Headers(init?.headers);
		if (url.includes('fums')) return new Response('', { status: 200 });
		if (headers.get('api-key') !== KEY || opts.fail) return new Response('', { status: 401 });
		if (url.includes('/passages/')) {
			const text = opts.long ? 'w '.repeat(400) : '¶ Placeholder  fetched\n words. ';
			return Response.json({
				data: { content: text, copyright: 'Placeholder notice.' },
				meta: { fumsToken: 'tok-1' }
			});
		}
		return Response.json({
			data: [
				{ id: 'angl', abbreviation: 'NIV', name: 'New International Version (Anglicised)' },
				{ id: 'niv-id', abbreviation: 'NIV', name: 'New International Version' }
			]
		});
	}) as typeof fetch;
	return { calls, fetchFn };
}

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('switch', () => {
	it('is on only with a key', () => {
		expect(bibleApiOn({})).toBe(false);
		expect(bibleApiOn({ BIBLE_API_KEY: '  ' })).toBe(false);
		expect(bibleApiOn({ BIBLE_API_KEY: KEY })).toBe(true);
	});

	it('makes no request without a key', async () => {
		const api = fakeApi();
		const n = await refreshVerseCache(db, undefined, [listVerse.ref], {
			fetchFn: api.fetchFn,
			force: true
		});
		expect(n).toBe(0);
		expect(api.calls).toEqual([]);
	});
});

describe('refreshVerseCache', () => {
	it('finds the NIV (not the Anglicised), fetches, tidies and stores', async () => {
		const api = fakeApi();
		const now = at('2026-12-03T10:02:00Z');
		expect(await refreshVerseCache(db, KEY, [listVerse.ref], { now, fetchFn: api.fetchFn })).toBe(
			1
		);
		expect(api.calls[1]).toContain('/bibles/niv-id/passages/COL.3.23-COL.3.24?');
		const row = await cachedVerse(db, listVerse.ref, now);
		expect(row).toMatchObject({ text: 'Placeholder fetched words.', bible_id: 'niv-id' });
	});

	it('fetches once an hour at most, and not again for 7 days', async () => {
		const api = fakeApi();
		const opts = { fetchFn: api.fetchFn };
		await refreshVerseCache(db, KEY, [listVerse.ref], { ...opts, now: at('2026-12-03T10:07:00Z') });
		expect(api.calls).toEqual([]);
		await refreshVerseCache(db, KEY, [listVerse.ref], { ...opts, now: at('2026-12-03T11:01:00Z') });
		const after = api.calls.length;
		await refreshVerseCache(db, KEY, [listVerse.ref], { ...opts, now: at('2026-12-06T11:01:00Z') });
		expect(api.calls.length).toBe(after);
		// Past 7 days: fetched again, reusing the known Bible id (no /bibles call).
		await refreshVerseCache(db, KEY, [listVerse.ref], { ...opts, now: at('2026-12-11T11:01:00Z') });
		expect(api.calls.length).toBe(after + 1);
	});

	it('removes rows past 30 days and never shows them', async () => {
		const api = fakeApi();
		await refreshVerseCache(db, KEY, [listVerse.ref], {
			now: at('2026-11-01T10:00:00Z'),
			fetchFn: api.fetchFn,
			force: true
		});
		expect(await cachedVerse(db, listVerse.ref, at('2026-12-02T10:00:00Z'))).toBeNull();
		await refreshVerseCache(db, KEY, ['Placeholder 1:1'], {
			now: at('2026-12-02T10:07:00Z'),
			fetchFn: api.fetchFn
		});
		const left = db.raw.prepare('SELECT COUNT(*) AS n FROM verse_cache').get() as { n: number };
		expect(left.n).toBe(0);
	});

	it('stores nothing on a refusal, an unreadable reference or a too-long reply, and never throws', async () => {
		for (const api of [fakeApi({ fail: true }), fakeApi({ long: true })]) {
			expect(
				await refreshVerseCache(db, KEY, [listVerse.ref, 'Placeholder 1:1'], {
					fetchFn: api.fetchFn,
					force: true
				})
			).toBe(0);
		}
		const broken = (async () => {
			throw new Error('offline');
		}) as typeof fetch;
		expect(
			await refreshVerseCache(db, KEY, [listVerse.ref], { fetchFn: broken, force: true })
		).toBe(0);
	});
});

describe('readers', () => {
	it('get the fetched words, the NIV label and the notice, else the list as it is', async () => {
		expect(await withFetchedWords(db, listVerse)).toEqual({ verse: listVerse, fums: '' });
		const api = fakeApi();
		await refreshVerseCache(db, KEY, [listVerse.ref], { fetchFn: api.fetchFn, force: true });
		const { verse, fums } = await withFetchedWords(db, listVerse);
		expect(verse).toMatchObject({
			ref: listVerse.ref,
			text: 'Placeholder fetched words.',
			version: 'NIV',
			credit: 'Placeholder notice.',
			via: 'api.bible'
		});
		expect(fums).toBe('tok-1');
		db.raw.prepare(`UPDATE verse_cache SET copyright = ''`).run();
		expect((await withFetchedWords(db, listVerse)).verse.credit).toBe(NIV_CREDIT);
	});

	it('report a view with random ids, never the token holder', async () => {
		const api = fakeApi();
		await reportVerseView('tok-1', api.fetchFn);
		await reportVerseView('', api.fetchFn);
		expect(api.calls).toHaveLength(1);
		const q = new URL(api.calls[0]).searchParams;
		expect(q.get('t')).toBe('tok-1');
		expect(q.get('dId')).toMatch(/^[0-9a-f-]{36}$/);
		expect(q.get('uId')).toBeNull();
	});

	it('tidy plain text', () => {
		expect(cleanText('  ¶ a\n\n b  ')).toBe('a b');
	});
});
