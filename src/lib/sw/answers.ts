// Recently opened search answers, readable at the booth with no signal (docs/SEARCH.md
// "Booth helpers"). They live in the service worker's saved-pages cache (PAGES), so every rule
// there applies with no new code: one person only (OWNER_HEADER), emptied on any sign in or
// out and whenever a page belongs to someone else. On top of that an answer is saved only
// when the page's owner mark is already this person's, never on a shared computer (`keep`),
// and only a first question (not a follow-up). The answers come from guides alone: rows
// about a person, a Sunday or a fault are never sent to the answerer (NOT_SENT).
import type { AskAnswer } from '#lib/server/search/ai/ask.js';
import { normalise } from '#lib/search/text.js';
import { OWNER_KEY, PAGES, type CachesLike } from './cache.js';

export const ANSWERS_KEY = '/__sw/answers';
export const ANSWERS_KEPT = 10;

export interface SavedAnswer {
	key: string;
	q: string;
	answer: AskAnswer;
	at: string;
}

const keyOf = (q: string) => normalise(q) || q.trim().toLowerCase();

async function read(caches: CachesLike, origin: string): Promise<SavedAnswer[]> {
	const cache = await caches.open(PAGES);
	const hit = await cache.match(origin + ANSWERS_KEY);
	if (!hit) return [];
	try {
		const items = (await hit.json()) as SavedAnswer[];
		return Array.isArray(items) ? items : [];
	} catch {
		return [];
	}
}

/**
 * Keep an answer for offline. Saved only when it found something, `keep` is true (not a
 * shared computer), and the saved pages already belong to `who` (the mark on the answer's own
 * response). Returns whether it was kept.
 */
export async function saveAnswer(
	caches: CachesLike,
	origin: string,
	input: { who: string | null; keep: boolean; q: string; answer: AskAnswer },
	now = new Date()
): Promise<boolean> {
	if (!input.keep || !input.who || !input.answer.found) return false;
	const cache = await caches.open(PAGES);
	const owner = await (await cache.match(origin + OWNER_KEY))?.text();
	if (owner !== input.who) return false;
	const key = keyOf(input.q);
	const items = [
		{ key, q: input.q, answer: input.answer, at: now.toISOString() },
		...(await read(caches, origin)).filter((i) => i.key !== key)
	].slice(0, ANSWERS_KEPT);
	await cache.put(
		origin + ANSWERS_KEY,
		new Response(JSON.stringify(items), { headers: { 'content-type': 'application/json' } })
	);
	return true;
}

/**
 * The questions this device has answers kept for, newest first: the question and the day
 * only, never the answer's words (the palette's "Recent answers"). Nothing while the saved
 * pages belong to no one (signed out, or a shared computer, where nothing was ever kept).
 */
export async function recentAnswers(
	caches: CachesLike,
	origin: string,
	n = 3
): Promise<{ q: string; at: string }[]> {
	const cache = await caches.open(PAGES);
	if (!(await cache.match(origin + OWNER_KEY))) return [];
	return (await read(caches, origin))
		.filter((i) => i?.answer?.found && typeof i.q === 'string' && typeof i.at === 'string')
		.slice(0, Math.max(0, n))
		.map(({ q, at }) => ({ q, at }));
}

/** The saved answer for these words, if this device kept one. */
export async function savedAnswer(
	caches: CachesLike,
	origin: string,
	q: string
): Promise<SavedAnswer | null> {
	const key = keyOf(q);
	return (await read(caches, origin)).find((i) => i.key === key) ?? null;
}
