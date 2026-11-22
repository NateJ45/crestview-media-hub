// Wiki search with no dependency: typo tolerant, runs in the browser over the entries that
// /wiki/search.json serves. Pure functions.
//
// Per query word: an exact word beats a word that starts with it, which beats a near miss
// (Damerau-Levenshtein 1 for words of 4+ letters, 2 for 8+). A word found in the symptoms
// counts 5, the title 4, a heading 3, the body 1. Every query word must match somewhere in
// the entry, or the entry is not a hit.
import { parseWiki, sections } from '#lib/editor/markdown.js';
import type { SearchEntry, SearchHit, WikiPage } from './types.js';

const WEIGHT = { symptoms: 5, title: 4, heading: 3, text: 1 } as const;
const QUALITY = { exact: 1, prefix: 0.8, fuzzy: 0.55 } as const;
const SNIPPET = 140;
const PER_PAGE = 2;

type SearchSource = Pick<WikiPage, 'slug' | 'title' | 'summary' | 'area' | 'symptoms' | 'body'>;

/** One entry for the page (summary and intro) plus one for each h2 and h3 section. */
export function buildEntries(pages: SearchSource[]): SearchEntry[] {
	const out: SearchEntry[] = [];
	for (const p of pages) {
		const secs = sections(parseWiki(p.body));
		const intro = secs[0]?.text ?? '';
		out.push({
			slug: p.slug,
			title: p.title,
			area: p.area,
			text: `${p.summary} ${intro}`.replace(/\s+/g, ' ').trim(),
			symptoms: p.symptoms
		});
		for (const s of secs.slice(1)) {
			out.push({
				slug: p.slug,
				title: p.title,
				heading: s.heading,
				anchor: s.anchor,
				area: p.area,
				text: s.text,
				symptoms: []
			});
		}
	}
	return out;
}

interface Word {
	norm: string;
	start: number;
	end: number;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Words of `text` with their offsets in the original string. */
function words(text: string): Word[] {
	const out: Word[] = [];
	for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) {
		out.push({ norm: fold(m[0]), start: m.index, end: m.index + m[0].length });
	}
	return out;
}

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
		// A one or two letter word only marks itself ("no" must not light up "nothing").
		const hit = (t: string) =>
			t.length < 3 ? quality(t, w.norm) === QUALITY.exact : quality(t, w.norm) > 0;
		if (tokens.some(hit)) {
			marks.push([w.start - start + lead.length, w.end - start + lead.length]);
		}
	}
	return { snippet, marks };
}

/** Search the entries. Best first; at most two hits from any one page. */
export function searchWiki(entries: SearchEntry[], query: string, limit = 12): SearchHit[] {
	const tokens = [...new Set(words(query).map((w) => w.norm))];
	if (!tokens.length) return [];
	const scored: { hit: SearchHit; order: number }[] = [];

	entries.forEach((e, order) => {
		const text = e.text.replace(/\s+/g, ' ');
		const fields = {
			symptoms: words(e.symptoms.join(' | ')),
			title: words(e.title),
			heading: words(e.heading ?? ''),
			text: words(text)
		};
		let score = 0;
		let bodyAt = -1;
		let bodyQ = 0;
		for (const t of tokens) {
			let top = 0;
			for (const f of ['symptoms', 'title', 'heading', 'text'] as const) {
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
		const { snippet, marks } = snippetOf(text, fields.text, tokens, bodyAt);
		scored.push({
			order,
			hit: {
				slug: e.slug,
				anchor: e.anchor ?? null,
				title: e.title,
				heading: e.heading ?? null,
				area: e.area,
				snippet,
				marks,
				score: Math.round(score * 100) / 100
			}
		});
	});

	scored.sort((a, b) => b.hit.score - a.hit.score || a.order - b.order);
	const perPage = new Map<string, number>();
	const out: SearchHit[] = [];
	for (const { hit } of scored) {
		const n = perPage.get(hit.slug) ?? 0;
		if (n >= PER_PAGE) continue;
		perPage.set(hit.slug, n + 1);
		out.push(hit);
		if (out.length >= limit) break;
	}
	return out;
}
