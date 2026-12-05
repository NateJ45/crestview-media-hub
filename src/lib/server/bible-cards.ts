// A scripture reference in a hub line turned into its NIV words (README "Hub integrations"), by the
// same rules as the daily verse (bible-api.ts): only with BIBLE_API_KEY set (else no request at
// all), words from `verse_cache` when younger than 30 days, else fetched once and stored there (no
// new table), nothing longer than MAX_TEXT, API.Bible's notice kept with the words. The caller
// reports one FUMS view per time the words are shown (`reportVerseView(card.fumsToken)`).
// Only single verses and verse ranges in one chapter; a whole chapter gives null. Never throws.
import { NIV_CREDIT } from '#lib/daily-verse.js';
import { passageIdOf } from '#lib/bible-ref.js';
import { bibleRefs, refLabel, type BibleRef } from '#lib/bible-refs.js';
import { bibleApiOn, cachedVerse, refreshVerseCache } from './bible-api.js';

export interface BibleCard {
	label: string;
	text: string;
	/** API.Bible's copyright notice, or the NIV credit when it sent none. */
	copyright: string;
	fumsToken: string;
}

export const MAX_CARDS = 3;

export async function bibleCard(
	db: D1Database,
	env: { BIBLE_API_KEY?: string },
	ref: BibleRef,
	opts: { now?: Date; fetch?: typeof fetch } = {}
): Promise<BibleCard | null> {
	try {
		if (!bibleApiOn(env)) return null;
		const label = refLabel(ref);
		if (!passageIdOf(label)) return null;
		const now = opts.now ?? new Date();
		let row = await cachedVerse(db, label, now);
		if (!row) {
			await refreshVerseCache(db, env.BIBLE_API_KEY, [label], {
				now,
				fetchFn: opts.fetch,
				force: true
			});
			row = await cachedVerse(db, label, now);
		}
		if (!row || !row.text) return null;
		return {
			label,
			text: row.text,
			copyright: row.copyright || NIV_CREDIT,
			fumsToken: row.fums_token
		};
	} catch {
		return null;
	}
}

/** Cards for the first few references found in `text` (none when the key is unset). */
export async function bibleCardsFor(
	db: D1Database,
	env: { BIBLE_API_KEY?: string },
	text: string,
	opts: { now?: Date; fetch?: typeof fetch } = {}
): Promise<BibleCard[]> {
	if (!bibleApiOn(env)) return [];
	const cards: BibleCard[] = [];
	const seen = new Set<string>();
	for (const ref of bibleRefs(text)) {
		if (cards.length >= MAX_CARDS) break;
		const label = refLabel(ref);
		if (seen.has(label)) continue;
		seen.add(label);
		const card = await bibleCard(db, env, ref, opts);
		if (card) cards.push(card);
	}
	return cards;
}
