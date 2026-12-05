// "Ask the hub": a short answer built ONLY from index rows the person may see, every sentence
// with a numbered link to its source. Retrieval comes first, with the viewer's own scope, so a
// model is never shown anything they could not open. No passages, no sources, a refusal or a
// failure all end the same way: "I could not find that in the hub". Only a count is kept.
//
// The answer streams (`askHubStream`): a sentence is let out only once it is finished AND its
// source numbers are passages this asker was given, so an unsourced sentence is never shown,
// not even for a moment. Follow-ups carry the earlier turns (memory only, in the browser), are
// retrieved again with the asker's own scope, and are counted like any question.
import type { Answerer, DraftSentence, Passage, Turn } from './provider.js';
import { countUse } from './settings.js';
import { NOT_SENT } from './meaning.js';
import { searchUnits, followingUnits, type SearchOptions } from '../query.js';
import type { Scope } from '../viewer.js';

export const ASK_PER_DAY = 100;
export const NOT_FOUND = 'I could not find that in the hub.';
/** Earlier turns a follow-up may carry: a question plus two follow-ups at most. */
export const MAX_FOLLOW_UPS = 2;
const MAX_SENTENCES = 5;
const PASSAGES = 6;

export interface AskSource {
	n: number;
	title: string;
	href: string;
}

export interface AskAnswer {
	found: boolean;
	sentences: { text: string; sources: number[] }[];
	sources: AskSource[];
	/** A help card matches: the page shows it above the answer. */
	helpCard: boolean;
	message?: string;
	/** Nothing in the hub answers it (not a limit or a failure): a guide gap. */
	unanswered?: boolean;
}

/** What the stream sends, one JSON object a line (`/search.json/ask`). */
export type AskEvent =
	/** First line, from the route: may this browser keep the answer for offline (not a shared computer)? */
	| { t: 'start'; keep: boolean }
	| { t: 'sentence'; text: string; sources: number[]; cite: AskSource[] }
	| { t: 'end'; answer: AskAnswer };

const nothing = (message = NOT_FOUND, helpCard = false): AskAnswer => ({
	found: false,
	sentences: [],
	sources: [],
	helpCard,
	message,
	...(message === NOT_FOUND ? { unanswered: true } : {})
});

/** The passages the question may be answered from, best first. */
export async function retrieve(
	db: D1Database,
	scope: Scope,
	question: string,
	opts: SearchOptions & { only?: readonly string[] } = {}
) {
	const { only, ...search } = opts;
	const found = await searchUnits(db, scope, question, { ...search, card: false });
	// `only` (chat's @Hub) narrows to the hub-knowledge kinds; it can never widen past NOT_SENT.
	const hits = found.ranked
		.filter((h) => !NOT_SENT.includes(h.kind) && (!only || only.includes(h.kind)))
		.slice(0, PASSAGES);
	if (!hits.length) return { passages: [], sources: [], helpCard: false };
	const { results } = await db
		.prepare(
			`SELECT uid, ref, seq, body FROM search_units WHERE uid IN (SELECT value FROM json_each(?1))`
		)
		.bind(JSON.stringify(hits.map((h) => h.uid)))
		.all<{ uid: string; ref: string; seq: number; body: string }>();
	const rows = new Map(results.map((r) => [r.uid, r]));
	const passages: Passage[] = [];
	for (const [i, h] of hits.entries()) {
		const row = rows.get(h.uid);
		let text = row?.body ?? h.snippet.text;
		// The first match brings the steps that follow it, so an answer can say what comes next.
		if (i === 0 && row) {
			const next = await followingUnits(db, scope, row.ref, row.seq, 2);
			text = [text, ...next.map((n) => n.body)].join(' ');
		}
		passages.push({
			n: i + 1,
			title: h.heading ? `${h.title}: ${h.heading}` : h.title,
			text: text.slice(0, 1500)
		});
	}
	return {
		passages,
		sources: hits.map((h, i) => ({
			n: i + 1,
			title: h.heading ? `${h.title}: ${h.heading}` : h.title,
			href: h.href
		})),
		helpCard: found.symptom && found.ranked.some((h) => h.kind === 'help')
	};
}

type Retrieved = Awaited<ReturnType<typeof retrieve>>;

/** Two retrievals as one list, the first one's passages first, renumbered 1 to 6. */
function merge(a: Retrieved, b: Retrieved): Retrieved {
	const seen = new Set<string>();
	const passages: Passage[] = [];
	const sources: AskSource[] = [];
	for (const r of [a, b])
		for (const p of r.passages) {
			const src = r.sources.find((s) => s.n === p.n)!;
			const key = `${src.href}|${p.title}`;
			if (seen.has(key) || passages.length >= PASSAGES) continue;
			seen.add(key);
			const n = passages.length + 1;
			passages.push({ ...p, n });
			sources.push({ ...src, n });
		}
	return { passages, sources, helpCard: a.helpCard };
}

/** Earlier turns as the browser sent them, trimmed to plain short strings. */
export function cleanHistory(raw: unknown): Turn[] | null {
	if (raw === undefined || raw === null) return [];
	if (!Array.isArray(raw)) return null;
	const turns: Turn[] = [];
	for (const t of raw) {
		const q = typeof t?.q === 'string' ? t.q.trim().slice(0, 300) : '';
		const a = typeof t?.a === 'string' ? t.a.trim().slice(0, 800) : '';
		if (!q) return null;
		turns.push({ q, a });
	}
	return turns;
}

/** One checked sentence, or null: words, and only numbers of passages this asker was given. */
export function checkSentence(s: DraftSentence, known: Set<number>) {
	const text = String(s?.text ?? '').trim();
	const sources = [...new Set((s?.sources ?? []).filter((n) => known.has(n)))];
	return text && sources.length ? { text, sources } : null;
}

async function* draftOf(
	answerer: Answerer,
	q: string,
	passages: Passage[],
	history: Turn[]
): AsyncGenerator<DraftSentence> {
	if (answerer.stream) {
		yield* answerer.stream(q, passages, history);
		return;
	}
	const draft = await answerer.answer(q, passages, history);
	if (draft.found) yield* draft.sentences;
}

export async function* askHubStream(
	db: D1Database,
	scope: Scope,
	question: string,
	answerer: Answerer,
	opts: SearchOptions & { perDay?: number; history?: Turn[] } = {}
): AsyncGenerator<AskEvent> {
	const end = (answer: AskAnswer): AskEvent => ({ t: 'end', answer });
	const q = question.trim().slice(0, 300);
	const history = opts.history ?? [];
	if (q.length < 3) return yield end(nothing('Ask a question in a few words.'));
	if (history.length > MAX_FOLLOW_UPS)
		return yield end(
			nothing('That is as far as one question goes. Start a new search to ask something else.')
		);
	// A follow-up ("and after that?") is looked up on its own words, then on the question before.
	let got = await retrieve(db, scope, q, opts);
	const before = history.at(-1)?.q;
	if (before && got.passages.length < PASSAGES)
		got = merge(got, await retrieve(db, scope, before, { ...opts, meaning: undefined }));
	const { passages, sources, helpCard } = got;
	if (!passages.length) return yield end(nothing(NOT_FOUND, helpCard));
	if (!(await countUse(db, 'ask', scope.today, opts.perDay ?? ASK_PER_DAY)))
		return yield end(nothing("Today's questions are used up. Search still works.", helpCard));
	const known = new Set(passages.map((p) => p.n));
	const shown: AskAnswer['sentences'] = [];
	const cited = new Set<number>();
	try {
		for await (const draft of draftOf(answerer, q, passages, history)) {
			const s = checkSentence(draft, known);
			// A sentence with no real source is not shown.
			if (!s) continue;
			shown.push(s);
			const cite = sources.filter((x) => s.sources.includes(x.n) && !cited.has(x.n));
			for (const c of cite) cited.add(c.n);
			yield { t: 'sentence', ...s, cite };
			if (shown.length >= MAX_SENTENCES) break;
		}
	} catch (e) {
		console.error('ask the hub failed', (e as Error).message);
		// What was already shown stays (each of it checked); with nothing, say so plainly.
		if (!shown.length)
			return yield end(
				nothing('The answer service did not reply. The search results still work.', helpCard)
			);
	}
	if (!shown.length) return yield end(nothing(NOT_FOUND, helpCard));
	yield end({
		found: true,
		sentences: shown,
		sources: sources.filter((s) => cited.has(s.n)),
		helpCard
	});
}

/** The whole answer at once (tests, and anything that does not stream). */
export async function askHub(
	db: D1Database,
	scope: Scope,
	question: string,
	answerer: Answerer,
	opts: SearchOptions & { perDay?: number; history?: Turn[] } = {}
): Promise<AskAnswer> {
	let last: AskAnswer = nothing();
	for await (const e of askHubStream(db, scope, question, answerer, opts))
		if (e.t === 'end') last = e.answer;
	return last;
}
