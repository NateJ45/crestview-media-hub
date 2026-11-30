// A stand-in with no network and no cost, for tests and for seeing the screens locally
// (SEARCH_AI_FAKE=on in dev). It only ever repeats the passages it was given.
import { queryWords, stem } from '#lib/search/text.js';
import type { Providers } from './provider.js';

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

export function fakeProviders(): Providers {
	return {
		embed: { model: 'fake-embed', embed: async (texts) => texts.map(fakeVector) },
		read: { model: 'fake-read', read: async () => 'Placeholder words read from a picture.' },
		answer: {
			model: 'fake-answer',
			async answer(question, passages) {
				const wanted = new Set(
					queryWords(question)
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
		}
	};
}
