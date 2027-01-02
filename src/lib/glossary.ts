// Glossary terms (DESIGN.md "Glossary terms", docs/REFERENCE.md "Glossary"). One `documents` row, kind
// `glossary`, slug `terms`, the whole list in `meta.items`, edited at /admin/content/terms with
// ListEditor. Readers get the published list over the code default below (never empty), and
// the reader marks the FIRST use of each term in a body with a dotted underline that opens a
// small card: the short meaning, an optional longer note, an optional link.
//
// Pure: no server imports, so the checks are unit-tested and shared by server and browser.
// The defaults are generic AV words in our own words: never real guide text, names or gear.
import {
	assignIds,
	isSafeLink,
	validateItems,
	type ListField,
	type ListItem,
	type ListProblems
} from '#lib/components/content/list-editor.js';
import { GLOSSARY_ROWS } from '#lib/content/glossary-terms.js';
import { wordsOf, type GlossaryTerm } from '#lib/glossary-match.js';

// Finding the words in a text lives in `glossary-match.ts`, without the list: a page that only reads
// imports that one, so it never carries every word and its meaning. Here for the server and the editor.
export * from '#lib/glossary-match.js';

export const GLOSSARY_KIND = 'glossary';
export const GLOSSARY_SLUG = 'terms';
export const GLOSSARY_TITLE = 'Glossary terms';
export const MAX_TERMS = 400;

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

/** The starting list: generic words every new volunteer meets (`content/glossary-terms.ts`). */
const DEFAULT_ITEMS: TermItem[] = GLOSSARY_ROWS.map(([id, term, aliases, short, more = '']) => ({
	id,
	term,
	aliases,
	short,
	more,
	href: '',
	hrefLabel: ''
}));

export function defaultTermItems(): TermItem[] {
	return DEFAULT_ITEMS.map((i) => ({ ...i }));
}

// ---------- reading and checking a stored list ----------

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const live = <T extends ListItem>(items: T[]) => items.filter((i) => !i.archived);
const KEYS = TERM_FIELDS.map((f) => f.key);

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
