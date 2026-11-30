// "Ask the hub": a short answer built ONLY from index rows the person may see, every sentence
// with a numbered link to its source. Retrieval comes first, with the viewer's own scope, so a
// model is never shown anything they could not open. No passages, no sources, a refusal or a
// failure all end the same way: "I could not find that in the hub". Only a count is kept.
import type { Answerer, Passage } from './provider.js';
import { countUse } from './settings.js';
import { NOT_SENT } from './meaning.js';
import { searchUnits, followingUnits, type SearchOptions } from '../query.js';
import type { Scope } from '../viewer.js';

export const ASK_PER_DAY = 100;
export const NOT_FOUND = 'I could not find that in the hub.';
const PASSAGES = 6;

export interface AskAnswer {
	found: boolean;
	sentences: { text: string; sources: number[] }[];
	sources: { n: number; title: string; href: string }[];
	/** A help card matches: the page shows it above the answer. */
	helpCard: boolean;
	message?: string;
}

const nothing = (message = NOT_FOUND, helpCard = false): AskAnswer => ({
	found: false,
	sentences: [],
	sources: [],
	helpCard,
	message
});

/** The passages the question may be answered from, best first. */
export async function retrieve(
	db: D1Database,
	scope: Scope,
	question: string,
	opts: SearchOptions = {}
) {
	const found = await searchUnits(db, scope, question, { ...opts, card: false });
	const hits = found.ranked.filter((h) => !NOT_SENT.includes(h.kind)).slice(0, PASSAGES);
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

export async function askHub(
	db: D1Database,
	scope: Scope,
	question: string,
	answerer: Answerer,
	opts: SearchOptions & { perDay?: number } = {}
): Promise<AskAnswer> {
	const q = question.trim().slice(0, 300);
	if (q.length < 3) return nothing('Ask a question in a few words.');
	const { passages, sources, helpCard } = await retrieve(db, scope, q, opts);
	if (!passages.length) return nothing(NOT_FOUND, helpCard);
	if (!(await countUse(db, 'ask', scope.today, opts.perDay ?? ASK_PER_DAY)))
		return nothing("Today's questions are used up. Search still works.", helpCard);
	try {
		const draft = await answerer.answer(q, passages);
		const known = new Set(passages.map((p) => p.n));
		const sentences = (draft.found ? draft.sentences : [])
			.map((s) => ({
				text: String(s.text ?? '').trim(),
				sources: [...new Set((s.sources ?? []).filter((n) => known.has(n)))]
			}))
			// A sentence with no source is not shown.
			.filter((s) => s.text && s.sources.length)
			.slice(0, 5);
		if (!sentences.length) return nothing(NOT_FOUND, helpCard);
		const used = new Set(sentences.flatMap((s) => s.sources));
		return { found: true, sentences, sources: sources.filter((s) => used.has(s.n)), helpCard };
	} catch (e) {
		console.error('ask the hub failed', (e as Error).message);
		return nothing('The answer service did not reply. The search results still work.', helpCard);
	}
}
