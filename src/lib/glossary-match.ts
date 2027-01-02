// Finding glossary terms in a text (DESIGN.md "Glossary terms"): what a page that only reads needs.
// The words come from the layout's data, so this file must never import `glossary.ts` or
// `content/glossary-terms`: that is every word and its meaning, about 10 KB a page would carry for
// nothing (docs/PERFORMANCE.md "Checks that keep it this way"). Pure: no server imports.
import type { Block, Inline, ParsedDoc } from '#lib/editor/types.js';

/** Where the A to Z list lives (each term at `#t-<id>`). */
export const TERMS_PAGE = '/my/learn/terms';

/** What readers get: only live items, aliases split. */
export interface GlossaryTerm {
	id: string;
	term: string;
	aliases: string[];
	short: string;
	more: string;
	href: string;
	hrefLabel: string;
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** The words a term is found by: its name and every alias, lower-cased, no blanks. */
export function wordsOf(i: { term?: unknown; aliases?: unknown }): string[] {
	const all = [
		str(i.term),
		...str(i.aliases)
			.split(',')
			.map((a) => a.trim())
	];
	const out: string[] = [];
	for (const w of all) {
		const k = w.replace(/\s+/g, ' ').toLowerCase();
		if (k && !out.includes(k)) out.push(k);
	}
	return out;
}

export interface TermMatcher {
	re: RegExp | null;
	byWord: Map<string, GlossaryTerm>;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** One regular expression for every word, longest first so "lower thirds" beats "lower third". */
export function termMatcher(terms: readonly GlossaryTerm[]): TermMatcher {
	const byWord = new Map<string, GlossaryTerm>();
	for (const t of terms)
		for (const w of wordsOf({ term: t.term, aliases: t.aliases.join(',') }))
			if (w.length >= 2 && !byWord.has(w)) byWord.set(w, t);
	const words = [...byWord.keys()].sort((a, b) => b.length - a.length);
	if (!words.length) return { re: null, byWord };
	// Whole words only: no letter or digit either side. Spaces inside a phrase match any run of
	// white space, so a line break in the middle of "lower third" still counts.
	const alts = words.map((w) => escape(w).replace(/ /g, '\\s+'));
	const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
	return { re, byWord };
}

export type TermPiece = { text: string; term?: GlossaryTerm };

/**
 * Splits one run of text into plain pieces and term pieces. `seen` holds term ids already
 * marked on this page: only the first use of a term is marked, later ones stay plain.
 */
export function splitTerms(text: string, m: TermMatcher, seen: Set<string>): TermPiece[] {
	if (!m.re || !text) return [{ text }];
	const out: TermPiece[] = [];
	let at = 0;
	m.re.lastIndex = 0;
	for (const hit of text.matchAll(m.re)) {
		const term = m.byWord.get(hit[0].replace(/\s+/g, ' ').toLowerCase());
		if (!term || seen.has(term.id)) continue;
		seen.add(term.id);
		if (hit.index > at) out.push({ text: text.slice(at, hit.index) });
		out.push({ text: hit[0], term });
		at = hit.index + hit[0].length;
	}
	if (at < text.length) out.push({ text: text.slice(at) });
	return out.length ? out : [{ text }];
}

/**
 * Walks a parsed body in reading order and returns the text nodes that hold a first use,
 * each with its pieces. Headings, links, code, expander titles and tickable steps are left
 * alone (a heading is a title, a link is already a link, and a step is one big checkbox
 * label, where a second control would not be allowed).
 */
export function markDoc(doc: ParsedDoc, m: TermMatcher, seen = new Set<string>()) {
	const marks = new Map<Inline, TermPiece[]>();
	if (!m.re) return marks;
	const inlines = (list: Inline[]) => {
		for (const n of list) {
			if (n.t === 'text') {
				const pieces = splitTerms(n.text, m, seen);
				if (pieces.some((p) => p.term)) marks.set(n, pieces);
			} else if (n.t === 'strong' || n.t === 'em') inlines(n.children);
		}
	};
	const blocks = (list: Block[]) => {
		for (const b of list) {
			if (b.t === 'p') inlines(b.children);
			else if (b.t === 'list') b.items.forEach(blocks);
			else if (b.t === 'callout' || b.t === 'quote' || b.t === 'details') blocks(b.blocks);
			else if (b.t === 'table') {
				b.header.forEach(inlines);
				b.rows.forEach((r) => r.forEach(inlines));
			}
		}
	};
	blocks(doc.blocks);
	return marks;
}

/** Several strings read in order (help card steps): each one's pieces, first uses only. */
export function markTexts(texts: readonly string[], m: TermMatcher): TermPiece[][] {
	const seen = new Set<string>();
	return texts.map((t) => splitTerms(t, m, seen));
}

/** The A to Z page's anchor for a term. */
export const termAnchor = (id: string) => `t-${id.replace(/[^a-z0-9-]/gi, '')}`;
