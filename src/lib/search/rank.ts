// Ranking for the hub search, with no dependency: typo tolerant, pure, runs in the browser
// over the items /search.json serves (and in tests).
//
// Per query word: an exact word beats a word that starts with it, which beats a near miss
// (Damerau-Levenshtein 1 for words of 4+ letters, 2 for 8+). A word found in the keywords
// counts 5, the title 4, a heading 3, the text 1. Every query word must match somewhere in
// the item, or the item is not a hit. A row named exactly what was typed counts 7 a word, more
// than any other row can, so it leads ("sound" finds the job Sound, then "Sound desk trainer").
import type { SearchItem, SearchResult } from './types.js';

const WEIGHT = { keywords: 5, title: 4, heading: 3, text: 1 } as const;
const QUALITY = { exact: 1, prefix: 0.8, fuzzy: 0.55 } as const;
const NAMED = { whole: 7, start: 1 } as const;
const SNIPPET = 140;
const PER_KEY = 2;

interface Word {
	norm: string;
	start: number;
	end: number;
}

export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Words of `text` with their offsets in the original string. */
export function words(text: string): Word[] {
	const out: Word[] = [];
	for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) {
		out.push({ norm: fold(m[0]), start: m.index, end: m.index + m[0].length });
	}
	return out;
}

/** The distinct folded words of a query. */
export const queryWords = (q: string) => [...new Set(words(q).map((w) => w.norm))];

/** Optimal string alignment distance: edits, inserts, deletes and swapped neighbours. */
export function editDistance(a: string, b: string): number {
	if (a === b) return 0;
	const rows = a.length + 1;
	const cols = b.length + 1;
	const d: number[][] = Array.from({ length: rows }, (_, i) => {
		const r = new Array<number>(cols).fill(0);
		r[0] = i;
		return r;
	});
	for (let j = 0; j < cols; j++) d[0][j] = j;
	for (let i = 1; i < rows; i++) {
		for (let j = 1; j < cols; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
				d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
			}
		}
	}
	return d[a.length][b.length];
}

/** How well query word `q` matches word `w`: 0 for no match. */
function quality(q: string, w: string): number {
	if (q === w) return QUALITY.exact;
	if (q.length >= 2 && w.length > q.length && w.startsWith(q)) return QUALITY.prefix;
	if (q.length >= 4) {
		const max = q.length >= 8 ? 2 : 1;
		if (Math.abs(q.length - w.length) <= max && editDistance(q, w) <= max) return QUALITY.fuzzy;
	}
	return 0;
}

/** Best match of `q` among a field's words: its quality and which word. */
function best(q: string, ws: Word[]): { q: number; at: number } {
	let top = 0;
	let at = -1;
	for (let i = 0; i < ws.length; i++) {
		const v = quality(q, ws[i].norm);
		if (v > top) {
			top = v;
			at = i;
			if (v === QUALITY.exact) break;
		}
	}
	return { q: top, at };
}

function snippetOf(text: string, ws: Word[], tokens: string[], hitAt: number) {
	if (text.length <= SNIPPET && hitAt < 0)
		return { snippet: text, marks: [] as [number, number][] };
	let start = 0;
	if (hitAt >= 0) start = Math.max(0, ws[hitAt].start - 50);
	if (start > 0) {
		const sp = text.indexOf(' ', start);
		start = sp === -1 || sp > ws[hitAt].start ? start : sp + 1;
	}
	let end = Math.min(text.length, start + SNIPPET);
	if (end < text.length) {
		const sp = text.lastIndexOf(' ', end);
		if (sp > start + SNIPPET / 2) end = sp;
	}
	const lead = start > 0 ? '…' : '';
	const snippet = lead + text.slice(start, end) + (end < text.length ? '…' : '');
	const marks: [number, number][] = [];
	for (const w of ws) {
		if (w.start < start || w.end > end) continue;
		// A word of under three letters only marks itself ("no" must not light up "nothing").
		const hit = (t: string) =>
			t.length < 3 ? quality(t, w.norm) === QUALITY.exact : quality(t, w.norm) > 0;
		if (tokens.some(hit)) {
			marks.push([w.start - start + lead.length, w.end - start + lead.length]);
		}
	}
	return { snippet, marks };
}

/** Search the items. Best first; at most two hits for any one key. */
export function searchItems<T extends SearchItem>(
	items: T[],
	query: string,
	limit = 30
): (T & SearchResult)[] {
	const tokens = queryWords(query);
	if (!tokens.length) return [];
	const typed = tokens.join(' ');
	const scored: { hit: T & SearchResult; order: number }[] = [];

	items.forEach((e, order) => {
		const text = e.text.replace(/\s+/g, ' ');
		const fields = {
			keywords: words((e.keywords ?? []).join(' | ')),
			title: words(e.title),
			heading: words(e.heading ?? ''),
			text: words(text)
		};
		let score = 0;
		let bodyAt = -1;
		let bodyQ = 0;
		for (const t of tokens) {
			let top = 0;
			for (const f of ['keywords', 'title', 'heading', 'text'] as const) {
				const m = best(t, fields[f]);
				if (m.q * WEIGHT[f] > top) top = m.q * WEIGHT[f];
				if (f === 'text' && m.q > bodyQ) {
					bodyQ = m.q;
					bodyAt = m.at;
				}
			}
			if (top === 0) return; // every word must match somewhere
			score += top;
		}
		const name = fields.title.map((w) => w.norm).join(' ');
		if (name === typed) score = NAMED.whole * tokens.length;
		else if (name.startsWith(typed)) score += NAMED.start;
		const { snippet, marks } = snippetOf(text, fields.text, tokens, bodyAt);
		scored.push({
			order,
			hit: { ...e, snippet, marks, score: Math.round(score * 100) / 100 }
		});
	});

	scored.sort((a, b) => b.hit.score - a.hit.score || a.order - b.order);
	const perKey = new Map<string, number>();
	const out: (T & SearchResult)[] = [];
	for (const { hit } of scored) {
		const n = perKey.get(hit.key) ?? 0;
		if (n >= PER_KEY) continue;
		perKey.set(hit.key, n + 1);
		out.push(hit);
		if (out.length >= limit) break;
	}
	return out;
}

/**
 * Results in groups by kind. "Fix it now" always leads (the booth on a bad morning), then
 * each group in order of its best hit; a tie keeps the order of SEARCH_KINDS.
 */
export function groupResults<T extends SearchResult>(
	hits: T[],
	kindOrder: readonly string[]
): { kind: T['kind']; hits: T[] }[] {
	const groups = new Map<T['kind'], T[]>();
	for (const h of hits) groups.set(h.kind, [...(groups.get(h.kind) ?? []), h]);
	return [...groups.entries()]
		.map(([kind, list]) => ({ kind, hits: list, top: list[0].score }))
		.sort(
			(a, b) =>
				Number(b.kind === 'fix') - Number(a.kind === 'fix') ||
				b.top - a.top ||
				kindOrder.indexOf(a.kind) - kindOrder.indexOf(b.kind)
		)
		.map(({ kind, hits }) => ({ kind, hits }));
}
