// "Ask the hub": an answer in three kinds of source (docs/SEARCH.md "Answer first"). Anything
// about the church comes ONLY from index rows the person may see, each line with a numbered link
// to its guide; a general explanation may rest on a web page the API itself cited (shown as a
// link) or on general knowledge (shown with a mark). Retrieval comes first, with the viewer's own
// scope, so a model is never shown anything they could not open. A refusal, a failure or nothing
// to say from any source ends with "I could not find that in the hub". Only a count is kept.
//
// The answer streams (`askHubStream`): a line is let out only once it is finished AND it has a
// source of some kind: passage numbers this asker was given, a web page the API cited, or the
// general-knowledge mark. A line that claims a passage this asker was not given is never shown,
// not even for a moment. Follow-ups carry the earlier turns (memory only, in the browser), are
// retrieved again with the asker's own scope, and are counted like any question.
import type { AnswerItem, Answerer, DraftSentence, Passage, Turn, WebSource } from './provider.js';
import type { LineKind, WebRef } from '#lib/search/answer-text.js';
import { countUse } from './settings.js';
import { NOT_SENT } from './meaning.js';
import { searchUnits, followingUnits, type SearchOptions } from '../query.js';
import type { Scope } from '../viewer.js';

export const ASK_PER_DAY = 100;
export const NOT_FOUND = 'I could not find that in the hub.';
/** Earlier turns a follow-up may carry: a question plus six follow-ups at most. */
export const MAX_FOLLOW_UPS = 6;
/** Lines of one answer (headings and bullets count), a ceiling and not a target. */
const MAX_LINES = 40;
/** Suggested next questions shown under an answer. */
const MAX_SUGGESTED = 3;
const PASSAGES = 6;

export interface AskSource {
	n: number;
	title: string;
	href: string;
}

/** One line as it is shown: words, guide numbers and, only when they apply, the rest. */
export interface AskLine {
	text: string;
	sources: number[];
	kind?: LineKind;
	/** Numbers of the web sources it rests on (`AskAnswer.web`). */
	web?: number[];
	general?: boolean;
}

export interface AskAnswer {
	found: boolean;
	sentences: AskLine[];
	sources: AskSource[];
	/** The web pages the answer cited, numbered in the order they were first cited. */
	web?: WebRef[];
	/** Questions the person might ask next. */
	follow?: string[];
	/** Found, but no line rests on a guide: only the web or general knowledge (a guide gap). */
	outside?: boolean;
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
	| ({ t: 'sentence'; cite: AskSource[]; webCite?: WebRef[] } & AskLine)
	| { t: 'follow'; questions: string[] }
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
		const a = typeof t?.a === 'string' ? t.a.trim().slice(0, 1500) : '';
		if (!q) return null;
		turns.push({ q, a });
	}
	return turns;
}

/**
 * One checked line, or null. A line may name guide passages (only those this asker was given
 * count; a line that names passages and none of them is real is dropped, whatever else it
 * says), web pages (only real http or https addresses), or be marked general knowledge. A
 * heading needs none. A line with no source of any kind is never shown.
 */
export function checkSentence(s: DraftSentence, known: Set<number>) {
	const text = String(s?.text ?? '').trim();
	if (!text) return null;
	const claimed = (s?.sources ?? []).filter((n) => Number.isInteger(n));
	const sources = [...new Set(claimed.filter((n) => known.has(n)))];
	if (claimed.length && !sources.length) return null;
	const kind = s?.kind === 'h' || s?.kind === 'li' || s?.kind === 'ol' ? s.kind : undefined;
	const web = (s?.web ?? []).filter(
		(w) => /^https?:\/\//i.test(String(w?.url ?? '')) && String(w.url).length <= 600
	);
	const general = s?.general === true;
	if (kind !== 'h' && !sources.length && !web.length && !general) return null;
	return { text, sources, kind, web, general };
}

/** Suggested next questions: plain, short, new, at most three. */
export function cleanFollow(raw: unknown, asked: string): string[] {
	if (!Array.isArray(raw)) return [];
	const seen = new Set([asked.trim().toLowerCase()]);
	const out: string[] = [];
	for (const r of raw) {
		const q = typeof r === 'string' ? r.replaceAll('**', '').replace(/\s+/g, ' ').trim() : '';
		if (q.length < 3 || q.length > 120 || seen.has(q.toLowerCase())) continue;
		seen.add(q.toLowerCase());
		out.push(q);
		if (out.length >= MAX_SUGGESTED) break;
	}
	return out;
}

async function* draftOf(
	answerer: Answerer,
	q: string,
	passages: Passage[],
	history: Turn[],
	web: boolean
): AsyncGenerator<AnswerItem> {
	if (answerer.stream) {
		yield* answerer.stream(q, passages, history, { web });
		return;
	}
	const draft = await answerer.answer(q, passages, history, { web });
	if (draft.found) yield* draft.sentences;
	if (draft.follow?.length) yield { follow: draft.follow };
}

/** The options of one ask. `web`: the web search tool may be used (the `ai.web` switch). */
export type AskOptions = SearchOptions & { perDay?: number; history?: Turn[]; web?: boolean };

export async function* askHubStream(
	db: D1Database,
	scope: Scope,
	question: string,
	answerer: Answerer,
	opts: AskOptions = {}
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
	// No passage is no reason to stop: a general idea can still be explained from the web or
	// general knowledge, and the model is told plainly that the guides had nothing.
	if (!(await countUse(db, 'ask', scope.today, opts.perDay ?? ASK_PER_DAY)))
		return yield end(nothing("Today's questions are used up. Search still works.", helpCard));
	const known = new Set(passages.map((p) => p.n));
	const shown: AskAnswer['sentences'] = [];
	const cited = new Set<number>();
	const web: WebRef[] = [];
	let follow: string[] = [];
	try {
		for await (const draft of draftOf(answerer, q, passages, history, opts.web ?? false)) {
			if ('follow' in draft) {
				follow = cleanFollow(draft.follow, q);
				if (follow.length) yield { t: 'follow', questions: follow };
				continue;
			}
			const s = checkSentence(draft, known);
			// A line with no real source is not shown.
			if (!s) continue;
			// Number each web page the first time it is cited, so the card can list them once.
			const refs: number[] = [];
			const fresh: WebRef[] = [];
			for (const w of s.web) {
				let ref = web.find((r) => r.url === w.url);
				if (!ref) {
					ref = { n: web.length + 1, url: w.url, title: w.title.slice(0, 160), site: w.site };
					web.push(ref);
					fresh.push(ref);
				}
				refs.push(ref.n);
			}
			const line: AskLine = { text: s.text, sources: s.sources };
			if (s.kind) line.kind = s.kind;
			if (refs.length) line.web = refs;
			if (s.general) line.general = true;
			shown.push(line);
			const cite = sources.filter((x) => s.sources.includes(x.n) && !cited.has(x.n));
			for (const c of cite) cited.add(c.n);
			yield { t: 'sentence', ...line, cite, ...(fresh.length ? { webCite: fresh } : {}) };
			if (shown.length >= MAX_LINES) break;
		}
	} catch (e) {
		console.error('ask the hub failed', (e as Error).message);
		// What was already shown stays (each of it checked); with nothing, say so plainly.
		if (!shown.length)
			return yield end(
				nothing('The answer service did not reply. The search results still work.', helpCard)
			);
	}
	// A heading on its own is not an answer.
	if (!shown.some((l) => l.kind !== 'h')) return yield end(nothing(NOT_FOUND, helpCard));
	yield end({
		found: true,
		sentences: shown,
		sources: sources.filter((s) => cited.has(s.n)),
		helpCard,
		...(web.length ? { web } : {}),
		...(follow.length ? { follow } : {}),
		...(shown.some((l) => l.sources.length) ? {} : { outside: true })
	});
}

/** The whole answer at once (tests, and anything that does not stream). */
export async function askHub(
	db: D1Database,
	scope: Scope,
	question: string,
	answerer: Answerer,
	opts: AskOptions = {}
): Promise<AskAnswer> {
	let last: AskAnswer = nothing();
	for await (const e of askHubStream(db, scope, question, answerer, opts))
		if (e.t === 'end') last = e.answer;
	return last;
}
