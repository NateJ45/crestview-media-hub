// The daily verse in the NIV from API.Bible (docs/REFERENCE.md "Daily verse", docs/SWITCH.md "NIV daily
// verse"). Off unless the Worker secret BIBLE_API_KEY is set; with it unset nothing here makes a
// request and the hub shows the verse list as it is.
//
// - Only the 5-minute pull fetches (`refreshVerseCache`), at most once an hour, today's and
//   tomorrow's references only, so a page view never waits on API.Bible and a month stays far
//   under the Starter plan's 5,000 calls.
// - `verse_cache` keeps one row per reference; a row is re-fetched after 7 days and never shown
//   or kept after 30 (API.Bible's caching rule). It is not backed up (EPHEMERAL_TABLES).
// - Each view of a fetched verse reports one FUMS view (`reportVerseView`, API.Bible's usage
//   count for the publisher) with random ids: never who is looking.
// - Nothing here throws. Any failure leaves the verse list's own wording on the page.
import { NIV_CREDIT, type Verse } from '#lib/daily-verse.js';
import { bibleIdOf, passageIdOf } from '#lib/bible-ref.js';

export const API_BASE = 'https://rest.api.bible/v1';
export const FUMS_URL = 'https://fums.api.bible/f3';
/** The translation fetched. */
export const API_VERSION = 'NIV';
/** Longest verse text kept; a longer reply is not shown (the list's wording is). */
export const MAX_TEXT = 600;
/** Longest whole chapter kept (reading-plan chapters, Daily Office lessons); Psalm 119 fits. */
export const MAX_CHAPTER = 16_000;

const DAY = 24 * 60 * 60 * 1000;
const REFRESH_AFTER = 7 * DAY;
const KEEP_FOR = 30 * DAY;

type Fetch = typeof fetch;

export function bibleApiOn(env: { BIBLE_API_KEY?: string }): boolean {
	return !!env.BIBLE_API_KEY?.trim();
}

interface CacheRow {
	ref: string;
	bible_id: string;
	version: string;
	text: string;
	copyright: string;
	fums_token: string;
	fetched_at: string;
}

/** A fetched verse for this reference, if one younger than 30 days is cached. Never throws. */
export async function cachedVerse(
	db: D1Database,
	ref: string,
	now = new Date()
): Promise<CacheRow | null> {
	try {
		return await db
			.prepare(`SELECT * FROM verse_cache WHERE ref = ? AND fetched_at >= ?`)
			.bind(ref, new Date(now.getTime() - KEEP_FOR).toISOString())
			.first<CacheRow>();
	} catch {
		return null;
	}
}

/** The verse from the list with the fetched NIV words and API.Bible's notice, when cached. */
export async function withFetchedWords(
	db: D1Database,
	verse: Verse,
	now = new Date()
): Promise<{ verse: Verse; fums: string }> {
	const row = await cachedVerse(db, verse.ref, now);
	if (!row) return { verse, fums: '' };
	return {
		verse: {
			...verse,
			text: row.text,
			version: row.version,
			credit: row.copyright || NIV_CREDIT,
			via: 'api.bible'
		},
		fums: row.fums_token
	};
}

/** API.Bible's plain text, tidied: paragraph marks gone, spaces single. */
export function cleanText(raw: string): string {
	return raw.replace(/¶/g, ' ').replace(/\s+/g, ' ').trim();
}

async function getJson(fetchFn: Fetch, key: string, path: string): Promise<unknown> {
	const res = await fetchFn(API_BASE + path, {
		headers: { 'api-key': key, accept: 'application/json' },
		signal: AbortSignal.timeout(8000)
	});
	if (!res.ok) throw new Error(`api.bible ${res.status}`);
	return res.json();
}

/** The id of the English NIV among the Bibles this key may read; null if it has none. */
export async function findBibleId(fetchFn: Fetch, key: string): Promise<string | null> {
	const body = (await getJson(fetchFn, key, '/bibles?language=eng')) as {
		data?: { id?: string; abbreviation?: string; abbreviationLocal?: string; name?: string }[];
	};
	const hit = (body.data ?? []).find(
		(b) =>
			(b.abbreviation === API_VERSION || b.abbreviationLocal === API_VERSION) &&
			!/anglici[sz]ed/i.test(b.name ?? '')
	);
	return hit?.id ?? null;
}

/** One passage as plain text with its copyright line and usage token. */
export async function fetchPassage(
	fetchFn: Fetch,
	key: string,
	bibleId: string,
	passageId: string,
	maxText = MAX_TEXT
): Promise<{ text: string; copyright: string; fums: string } | null> {
	// A whole chapter ("GEN.1", two parts) comes through the chapters door, a verse or range
	// ("COL.3.23-COL.3.24") through passages. Same flags, same limits per piece.
	const door = passageId.includes('-') || passageId.split('.').length > 2 ? 'passages' : 'chapters';
	const q = new URLSearchParams({
		'content-type': 'text',
		'include-notes': 'false',
		'include-titles': 'false',
		'include-chapter-numbers': 'false',
		'include-verse-numbers': 'false',
		'include-verse-spans': 'false'
	});
	const body = (await getJson(
		fetchFn,
		key,
		`/bibles/${encodeURIComponent(bibleId)}/${door}/${encodeURIComponent(passageId)}?${q}`
	)) as { data?: { content?: string; copyright?: string }; meta?: { fumsToken?: string } };
	const text = cleanText(body.data?.content ?? '');
	if (!text || text.length > maxText) return null;
	return {
		text,
		copyright: cleanText(body.data?.copyright ?? ''),
		fums: body.meta?.fumsToken ?? ''
	};
}

/**
 * From the pull: drops rows past 30 days, then fetches the given references that have no row
 * younger than 7 days. Fetches only in the first five minutes of an hour (one pull an hour) unless
 * `force`, so a broken key costs at most a few dozen calls a day. Never throws; returns how many
 * references it stored.
 */
export async function refreshVerseCache(
	db: D1Database,
	key: string | undefined,
	refs: string[],
	opts: { now?: Date; fetchFn?: Fetch; force?: boolean } = {}
): Promise<number> {
	const now = opts.now ?? new Date();
	const fetchFn = opts.fetchFn ?? fetch;
	if (!key?.trim()) return 0;
	try {
		await db
			.prepare(`DELETE FROM verse_cache WHERE fetched_at < ?`)
			.bind(new Date(now.getTime() - KEEP_FOR).toISOString())
			.run();
		if (!opts.force && now.getUTCMinutes() >= 5) return 0;
		const fresh = new Date(now.getTime() - REFRESH_AFTER).toISOString();
		const due: string[] = [];
		for (const ref of new Set(refs)) {
			const row = await db
				.prepare(`SELECT 1 AS ok FROM verse_cache WHERE ref = ? AND fetched_at >= ?`)
				.bind(ref, fresh)
				.first();
			if (!row && bibleIdOf(ref)) due.push(ref);
		}
		if (!due.length) return 0;
		const known = await db
			.prepare(`SELECT bible_id FROM verse_cache WHERE version = ? ORDER BY fetched_at DESC`)
			.bind(API_VERSION)
			.first<{ bible_id: string }>();
		const bibleId = known?.bible_id ?? (await findBibleId(fetchFn, key.trim()));
		if (!bibleId) return 0;
		let stored = 0;
		for (const ref of due) {
			const got = await fetchPassage(
				fetchFn,
				key.trim(),
				bibleId,
				bibleIdOf(ref)!,
				passageIdOf(ref) ? MAX_TEXT : MAX_CHAPTER
			).catch(() => null);
			if (!got) continue;
			await db
				.prepare(
					`INSERT INTO verse_cache (ref, bible_id, version, text, copyright, fums_token, fetched_at)
					 VALUES (?, ?, ?, ?, ?, ?, ?)
					 ON CONFLICT(ref) DO UPDATE SET bible_id = excluded.bible_id,
					   version = excluded.version, text = excluded.text,
					   copyright = excluded.copyright, fums_token = excluded.fums_token,
					   fetched_at = excluded.fetched_at`
				)
				.bind(ref, bibleId, API_VERSION, got.text, got.copyright, got.fums, now.toISOString())
				.run();
			stored++;
		}
		return stored;
	} catch {
		return 0;
	}
}

/** API.Bible's usage count for one view, with random ids (never who). Never throws. */
export async function reportVerseView(token: string, fetchFn: Fetch = fetch): Promise<void> {
	if (!token) return;
	try {
		const q = new URLSearchParams({
			t: token,
			dId: crypto.randomUUID(),
			sId: crypto.randomUUID()
		});
		await fetchFn(`${FUMS_URL}?${q}`, { signal: AbortSignal.timeout(5000) });
	} catch {
		// A missed count changes nothing on the page.
	}
}
