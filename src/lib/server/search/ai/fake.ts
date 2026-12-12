// A stand-in with no network and no cost, for tests and for seeing the screens locally
// (SEARCH_AI_FAKE=on in dev). It only ever repeats the passages it was given, and it streams
// the way Claude does (lines of text in small pieces), so the sentence check runs the same.
import { queryWords, stem } from '#lib/search/text.js';
import {
	sentencesFrom,
	type AnswerItem,
	type Drafted,
	type Passage,
	type Piece,
	type Providers,
	type Turn,
	type WebSource
} from './provider.js';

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

function fakeDraft(question: string, passages: Passage[], history: Turn[] = []): Drafted {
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

/** The page the fake pretends the web search found (a placeholder address, never fetched). */
const FAKE_PAGE: WebSource = {
	url: 'https://example.com/plain-guide-to-audio-terms',
	title: 'A plain guide to audio terms',
	site: 'example.com'
};

const FILLER = new Set([
	'what',
	'does',
	'mean',
	'means',
	'explain',
	'expand',
	'about',
	'with',
	'terms',
	'there',
	'this',
	'that',
	'when',
	'where',
	'which',
	'should'
]);

/** The words in the question worth explaining, for the stand-in's general line. */
const topicOf = (question: string, history: Turn[] = []) =>
	queryWords(`${question} ${history.at(-1)?.q ?? ''}`)
		.filter((w) => w.length > 3 && !FILLER.has(w))
		.slice(0, 2)
		.join(' ') || 'this';

/** The structured answer a real model writes: lines with their marks, the web line cited. */
function fakeSegments(
	question: string,
	passages: Passage[],
	history: Turn[] | undefined,
	web: boolean
): { text: string; cites: WebSource[] }[] {
	const draft = fakeDraft(question, passages, history);
	const topic = topicOf(question, history);
	const first = draft.sentences[0];
	const out: { text: string; cites: WebSource[] }[] = [];
	const say = (text: string, cites: WebSource[] = []) => out.push({ text: `${text}\n`, cites });
	say(
		first
			? `${first.text} [${first.sources.join('][')}]`
			: `Here is a plain explanation of ${topic}, from general ideas rather than the guides. [general]`
	);
	say('## Key terms');
	say(`- **${topic}**: the idea in a few plain words, as most sound guides use it. [general]`);
	if (web)
		say(
			`- **Where it shows up**: web pages on audio basics describe ${topic} the same way. [web]`,
			[FAKE_PAGE]
		);
	for (const p of draft.sentences.slice(1, 3)) say(`- ${p.text} [${p.sources.join('][')}]`);
	if (draft.sentences.length > 1) {
		say('## Steps');
		draft.sentences
			.slice(1, 3)
			.forEach((p, i) => say(`${i + 1}. ${p.text} [${p.sources.join('][')}]`));
	}
	say(`Follow-up: What does ${topic} do in practice?`);
	say('Follow-up: Where is this in the guides?');
	return out;
}

/** The answer written out as Claude streams it: pieces of a few letters, a block at a time. */
async function* fakePieces(
	question: string,
	passages: Passage[],
	history: Turn[] | undefined,
	web: boolean,
	pause: number
): AsyncGenerator<Piece> {
	for (const seg of fakeSegments(question, passages, history, web)) {
		for (let i = 0; i < seg.text.length; i += 6) {
			if (pause) await new Promise((r) => setTimeout(r, pause));
			yield seg.text.slice(i, i + 6);
		}
		yield { cites: seg.cites };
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
			stream: (question, passages, history, o): AsyncIterable<AnswerItem> =>
				sentencesFrom(fakePieces(question, passages, history, o?.web ?? false, pause), {
					web: o?.web ?? false
				})
		}
	};
}
