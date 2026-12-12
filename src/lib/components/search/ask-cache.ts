// The browser side of "Ask the hub". The answer streams from /search.json/ask one checked
// sentence at a time (the server lets a sentence out only when its sources are real).
//
// One answer per question per tab: the palette and the results page share it, so opening
// "See all results" after an answer in the palette does not ask (and count) again, and a
// second card asking while the first is still streaming gets the same sentences. Memory only:
// a reload or sign out forgets it. Follow-ups are never shared or kept: each is its own ask.
// Offline, a first question falls back to the copy this person's device kept (sw/answers.ts).
import type { AskAnswer, AskEvent, AskLine, AskSource } from '#lib/server/search/ai/ask.js';
import type { WebRef } from '#lib/search/answer-text.js';
import { answerText } from '#lib/search/answer-text.js';
import type { Turn } from '#lib/server/search/ai/provider.js';
import { OWNER_HEADER, type CachesLike } from '#lib/sw/cache.js';
import { recentAnswers, saveAnswer, savedAnswer } from '#lib/sw/answers.js';

/** One line as it streams in: the words, where each came from, and the sources new with it. */
export interface StreamedSentence extends AskLine {
	cite: AskSource[];
	webCite: WebRef[];
}

export interface AskResult extends AskAnswer {
	/** Read from this device's saved copy (offline), with when it was saved. */
	savedAt?: string;
	/** Opened again from "Recent answers": the saved copy, shown without asking a second time. */
	recalled?: boolean;
}

type OnSentence = (s: StreamedSentence) => void;

const KEEP = 20;

interface Entry {
	sentences: StreamedSentence[];
	listeners: Set<OnSentence>;
	done: Promise<AskResult>;
}

const answers = new Map<string, Entry>();

const keyOf = (q: string) => q.trim().toLowerCase().replace(/\s+/g, ' ');

const browserCaches = (): CachesLike | null =>
	typeof caches === 'undefined' ? null : (caches as unknown as CachesLike);

/** Read the stream line by line, telling `onSentence` about each sentence as it arrives. */
async function stream(
	q: string,
	thread: Turn[],
	onSentence: OnSentence
): Promise<{ answer: AskAnswer; keep: boolean; who: string | null }> {
	const res = await fetch('/search.json/ask', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(thread.length ? { q, thread } : { q })
	});
	if (!res.ok || !res.body) throw new Error('no answer');
	const who = res.headers.get(OWNER_HEADER);
	const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
	let buffer = '';
	let keep = false;
	let answer: AskAnswer | null = null;
	const shown: StreamedSentence[] = [];
	let follow: string[] = [];
	const take = (line: string) => {
		if (!line.trim()) return;
		const e = JSON.parse(line) as AskEvent;
		if (e.t === 'start') keep = e.keep;
		else if (e.t === 'sentence') {
			const { t: _t, cite, webCite, ...said } = e;
			const s: StreamedSentence = { ...said, cite, webCite: webCite ?? [] };
			shown.push(s);
			onSentence(s);
		} else if (e.t === 'follow') follow = e.questions;
		else if (e.t === 'end') answer = e.answer;
	};
	for (;;) {
		const { value, done } = await reader.read();
		if (done) break;
		buffer += value;
		let nl: number;
		while ((nl = buffer.indexOf('\n')) >= 0) {
			take(buffer.slice(0, nl));
			buffer = buffer.slice(nl + 1);
		}
	}
	take(buffer);
	if (answer) return { answer, keep, who };
	// Cut off before the end: what was shown stands (every sentence of it was checked).
	if (!shown.length) throw new Error('no answer');
	return {
		answer: {
			found: true,
			sentences: shown.map(({ cite: _c, webCite: _w, ...line }) => line),
			sources: shown.flatMap((s) => s.cite),
			web: shown.flatMap((s) => s.webCite),
			follow,
			helpCard: false
		},
		keep: false,
		who
	};
}

async function offline(q: string): Promise<AskResult> {
	const store = browserCaches();
	const saved = store ? await savedAnswer(store, location.origin, q).catch(() => null) : null;
	if (!saved) throw new Error('offline');
	return { ...saved.answer, savedAt: saved.at };
}

/** "Recent answers": the questions this device kept an answer for (question and day only). */
export async function recentAsked(n = 3): Promise<{ q: string; at: string }[]> {
	const store = browserCaches();
	if (!store) return [];
	return recentAnswers(store, location.origin, n).catch(() => []);
}

/**
 * Put the saved answer for these words into this tab's memory, so opening it again from
 * "Recent answers" shows the kept copy and never asks (or counts) a second time. False when
 * this device has no copy.
 */
export async function recall(q: string): Promise<boolean> {
	const key = keyOf(q);
	if (answers.has(key)) return true;
	const store = browserCaches();
	const saved = store ? await savedAnswer(store, location.origin, q).catch(() => null) : null;
	if (!saved) return false;
	answers.set(key, {
		sentences: [],
		listeners: new Set(),
		done: Promise.resolve({ ...saved.answer, savedAt: saved.at, recalled: true })
	});
	return true;
}

/** A first question: shared across the tab, streamed to every card that asks it. */
export function askOnce(q: string, onSentence?: OnSentence): Promise<AskResult> {
	const key = keyOf(q);
	const known = answers.get(key);
	if (known) {
		if (onSentence) {
			for (const s of known.sentences) onSentence(s);
			known.listeners.add(onSentence);
			known.done.finally(() => known.listeners.delete(onSentence));
		}
		return known.done;
	}
	const entry: Entry = {
		sentences: [],
		listeners: new Set(onSentence ? [onSentence] : []),
		done: Promise.resolve(null as unknown as AskResult)
	};
	entry.done = stream(q, [], (s) => {
		entry.sentences.push(s);
		for (const l of entry.listeners) l(s);
	})
		.then(({ answer, keep, who }) => {
			const store = browserCaches();
			if (store) saveAnswer(store, location.origin, { who, keep, q, answer }).catch(() => {});
			return answer as AskResult;
		})
		.catch((e) => {
			// A failure is not kept: the next try asks again. Offline, the saved copy answers.
			answers.delete(key);
			return offline(q).catch(() => {
				throw e;
			});
		});
	answers.set(key, entry);
	while (answers.size > KEEP) answers.delete(answers.keys().next().value as string);
	return entry.done;
}

/** A follow-up, with the earlier turns of this card's thread. Never shared, never saved. */
export async function askFollowUp(
	q: string,
	thread: Turn[],
	onSentence: OnSentence
): Promise<AskResult> {
	return (await stream(q, thread, onSentence)).answer;
}

/** Plain words of an answer, for the next follow-up's context. */
export const answerWords = (a: AskAnswer) => answerText(a.sentences);
