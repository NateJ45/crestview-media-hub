// Glossary terms (DESIGN.md "Glossary terms", README "Glossary"). One `documents` row, kind
// `glossary`, slug `terms`, the whole list in `meta.items`, edited at /admin/content/terms with
// ListEditor. Readers get the published list over the code default below (never empty), and
// the reader marks the FIRST use of each term in a body with a dotted underline that opens a
// small card: the short meaning, an optional longer note, an optional link.
//
// Pure: no server imports, so the matcher is unit-tested and shared by server and browser.
// The defaults are generic AV words in our own words: never real guide text, names or gear.
import {
	assignIds,
	isSafeLink,
	validateItems,
	type ListField,
	type ListItem,
	type ListProblems
} from '#lib/components/content/list-editor.js';
import type { Block, Inline, ParsedDoc } from '#lib/editor/types.js';

export const GLOSSARY_KIND = 'glossary';
export const GLOSSARY_SLUG = 'terms';
export const GLOSSARY_TITLE = 'Glossary terms';
export const MAX_TERMS = 200;
/** Where the A to Z list lives (each term at `#t-<id>`). */
export const TERMS_PAGE = '/my/learn/terms';

export const TERM_LIMITS = {
	term: 40,
	aliases: 160,
	short: 160,
	more: 600,
	href: 300,
	hrefLabel: 60
};

/** A stored item, as ListEditor edits it (flat strings). */
export type TermItem = ListItem & {
	term?: string;
	aliases?: string;
	short?: string;
	more?: string;
	href?: string;
	hrefLabel?: string;
};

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

export const TERM_FIELDS: ListField[] = [
	{
		key: 'term',
		label: 'Word or phrase',
		hint: 'As people write it, for example "Lower third".',
		type: 'text',
		required: true,
		max: TERM_LIMITS.term
	},
	{
		key: 'aliases',
		label: 'Other ways to write it',
		hint: 'Optional. Separate with commas, for example "lower thirds, name strap".',
		type: 'text',
		max: TERM_LIMITS.aliases
	},
	{
		key: 'short',
		label: 'What it means',
		hint: 'One short sentence. This is what the card shows first.',
		type: 'textarea',
		required: true,
		max: TERM_LIMITS.short
	},
	{
		key: 'more',
		label: 'More about it',
		hint: 'Optional. A few sentences shown under "Tell me more".',
		type: 'textarea',
		max: TERM_LIMITS.more
	},
	{
		key: 'href',
		label: 'Link to read more',
		hint: 'Optional. A guide in the hub (/wiki/...) or another site (https://...).',
		type: 'url',
		max: TERM_LIMITS.href
	},
	{
		key: 'hrefLabel',
		label: 'Link words',
		hint: 'Optional. For example "Read the sound guide". Empty reads "Read more".',
		type: 'text',
		max: TERM_LIMITS.hrefLabel
	}
];

/** The starting list: generic words every new volunteer meets. Placeholder-safe. */
const DEFAULT_ITEMS: TermItem[] = [
	{
		id: 'gain',
		term: 'Gain',
		aliases: '',
		short: 'How much a channel boosts the signal coming in, before the fader.',
		more: 'Set gain first so a voice is strong but never touches the red. Then use the fader for how loud it is in the room.',
		href: '',
		hrefLabel: ''
	},
	{
		id: 'fader',
		term: 'Fader',
		aliases: 'faders',
		short: 'The slider on a desk channel that sets how loud it is in the mix.',
		more: '',
		href: '',
		hrefLabel: ''
	},
	{
		id: 'feedback',
		term: 'Feedback',
		aliases: '',
		short: 'The loud squeal when a microphone picks up its own sound from a speaker.',
		more: 'Pull the fader of the mic that is squealing down first, then find out why. Moving the mic away from the speaker usually fixes it.',
		href: '',
		hrefLabel: ''
	},
	{
		id: 'lower-third',
		term: 'Lower third',
		aliases: 'lower thirds',
		short: 'Words shown across the bottom of the screen, like a name or a song title.',
		more: '',
		href: '',
		hrefLabel: ''
	},
	{
		id: 'mute-group',
		term: 'Mute group',
		aliases: 'mute groups',
		short: 'One button that mutes a set of channels together.',
		more: '',
		href: '',
		hrefLabel: ''
	},
	{
		id: 'dca',
		term: 'DCA',
		aliases: 'DCAs',
		short:
			'One fader that turns a group of channels up or down together, without mixing them into one.',
		more: '',
		href: '',
		hrefLabel: ''
	}
];

export function defaultTermItems(): TermItem[] {
	return DEFAULT_ITEMS.map((i) => ({ ...i }));
}

// ---------- reading and checking a stored list ----------

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const live = <T extends ListItem>(items: T[]) => items.filter((i) => !i.archived);
const KEYS = TERM_FIELDS.map((f) => f.key);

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

/** Keeps only the known keys, trims text, gives every item a permanent id. */
export function cleanTermItems(raw: unknown): TermItem[] {
	if (!Array.isArray(raw)) return [];
	const cleaned = raw
		.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
		.slice(0, MAX_TERMS)
		.map((r) => {
			const it: TermItem = { id: str(r.id) };
			for (const k of KEYS) it[k] = str(r[k]);
			if (r.archived === true) it.archived = true;
			return it;
		});
	const seen = new Set<string>();
	return assignIds(cleaned).map((it) => {
		if (!seen.has(it.id)) return (seen.add(it.id), it);
		const id = `term-${seen.size + 1}-${Math.random().toString(36).slice(2, 8)}`;
		seen.add(id);
		return { ...it, id };
	});
}

export type TermCheck =
	{ ok: true; items: TermItem[] } | { ok: false; problems: ListProblems; message: string };

/** The server's check before a save: fields, safe links, and no word used by two terms. */
export function validateTermItems(raw: unknown): TermCheck {
	const items = cleanTermItems(raw);
	if (!live(items).length)
		return {
			ok: false,
			problems: {},
			message: 'Keep at least one term. Archive the rest instead of all of them.'
		};
	const problems = validateItems(items, TERM_FIELDS);
	const owner = new Map<string, string>();
	for (const i of live(items)) {
		if (str(i.href) && !isSafeLink(str(i.href))) (problems[i.id] ??= {}).href ??= 'Check the link.';
		for (const w of wordsOf(i)) {
			if (w.length < 2) {
				(problems[i.id] ??= {}).aliases ??= 'Each word needs at least two letters.';
				continue;
			}
			const first = owner.get(w);
			if (first && first !== i.id) {
				(problems[i.id] ??= {}).aliases ??= `"${w}" is already used by another term.`;
			} else owner.set(w, i.id);
		}
	}
	return Object.keys(problems).length
		? {
				ok: false,
				problems,
				message: 'Some of these need another look. The problems are beside the fields.'
			}
		: { ok: true, items };
}

/** A stored list, or null when it is missing or not valid (the reader then uses the default). */
export function readTermItems(meta: unknown): TermItem[] | null {
	const raw = (meta as { items?: unknown } | null)?.items;
	if (!Array.isArray(raw)) return null;
	const checked = validateTermItems(raw);
	return checked.ok ? checked.items : null;
}

/** Items as readers see them: live only, aliases split, sorted A to Z. */
export function toTerms(items: TermItem[]): GlossaryTerm[] {
	return live(items)
		.map((i) => ({
			id: i.id,
			term: str(i.term),
			aliases: str(i.aliases)
				.split(',')
				.map((a) => a.trim())
				.filter(Boolean),
			short: str(i.short),
			more: str(i.more),
			href: isSafeLink(str(i.href)) ? str(i.href) : '',
			hrefLabel: str(i.hrefLabel)
		}))
		.filter((t) => t.term && t.short)
		.sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }));
}

/** The published list over the default: never empty. */
export function resolveTerms(meta: unknown): GlossaryTerm[] {
	const items = meta === undefined ? null : readTermItems(meta);
	const terms = items ? toTerms(items) : [];
	return terms.length ? terms : toTerms(defaultTermItems());
}

export const DEFAULT_TERMS: GlossaryTerm[] = resolveTerms(undefined);

// ---------- finding terms in text ----------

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
