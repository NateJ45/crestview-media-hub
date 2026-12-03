// A stand-in with no network and no cost, for tests and for seeing the screens locally
// (SEARCH_AI_FAKE=on in dev). It only ever repeats the passages it was given, and it streams
// the way Claude does (lines of text in small pieces), so the sentence check runs the same.
import { queryWords, stem } from '#lib/search/text.js';
import { sentencesFrom, type Passage, type Providers, type Turn } from './provider.js';

const DIMS = 64;

/** Bag of stemmed words hashed into a small vector: shared words, similar vectors. */
export function fakeVector(text: string): number[] {
	const v = new Array<number>(DIMS).fill(0);
	for (const w of queryWords(text).map(stem)) {
		let h = 7;
		for (const c of w) h = (h * 31 + c.charCodeAt(0)) >>> 0;
		v[h % DIMS] += 1;
	}
	return v;
}

function fakeDraft(question: string, passages: Passage[], history: Turn[] = []) {
	// A follow-up borrows the words of the question before it, as a reader would.
	const words = `${question} ${history.at(-1)?.q ?? ''}`;
	const wanted = new Set(
		queryWords(words)
			.map(stem)
			.filter((w) => w.length > 2)
	);
	const used = passages.filter((p) =>
		queryWords(`${p.title} ${p.text}`).some((w) => wanted.has(stem(w)))
	);
	return {
		found: used.length > 0,
		sentences: used.slice(0, 3).map((p) => ({
			text: `${p.text.split(/(?<=[.!?])\s/)[0].replace(/[.!?]*$/, '')}.`,
			sources: [p.n]
		}))
	};
}

/** The draft written out as Claude streams it: lines ending in [n], in pieces of a few letters. */
async function* fakePieces(
	question: string,
	passages: Passage[],
	history: Turn[] | undefined,
	pause: number
): AsyncGenerator<string> {
	const draft = fakeDraft(question, passages, history);
	const text = draft.found
		? draft.sentences.map((s) => `${s.text} [${s.sources.join('][')}]`).join('\n')
		: 'NONE';
	for (let i = 0; i < text.length; i += 6) {
		if (pause) await new Promise((r) => setTimeout(r, pause));
		yield text.slice(i, i + 6);
	}
}

/** `pause` (ms between pieces) makes the stream visible in a local preview; tests use 0. */
export function fakeProviders(opts: { pause?: number } = {}): Providers {
	const pause = opts.pause ?? 0;
	return {
		embed: { model: 'fake-embed', embed: async (texts) => texts.map(fakeVector) },
		read: { model: 'fake-read', read: async () => 'Placeholder words read from a picture.' },
		answer: {
			model: 'fake-answer',
			answer: async (question, passages, history) => fakeDraft(question, passages, history),
			stream: (question, passages, history) =>
				sentencesFrom(fakePieces(question, passages, history, pause))
		}
	};
}
