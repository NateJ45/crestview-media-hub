// "Find a word" on Website and words (/admin/content), and "Edit these words" on a live page: what
// every section says, which editor keeps it, and the address that opens that editor on the very
// field. Pure; the routes hand in the pages as the page editor opens them.
import { asRead } from '#lib/editor/find-words.js';
import { sectionName } from './edit';
import { inlinePlain } from './inline';
import { BLOCKS, type Field } from './registry';
import type { Block, PageMeta } from './types';

type Obj = Record<string, unknown>;

/** One piece of writing in a section. `home`: the editor that keeps it, when that is not the page's. */
export type Said = { text: string; home: string | null };

/** Everything a section says to visitors, in the form's order. Another style's leftovers are not said. */
export function saidIn(block: Block): Said[] {
	const out: Said[] = [];
	const look = String((block as unknown as Obj).variant ?? '');
	const walk = (obj: Obj, fields: Field[], home: string | null) => {
		for (const f of fields) {
			if (f.address || (f.styles && !f.styles.includes(look))) continue;
			const v = obj[f.name];
			const add = (s: unknown) => {
				if (typeof s === 'string' && s.trim())
					out.push({ text: s.trim(), home: f.elsewhere ? home : null });
			};
			if (f.kind === 'text' || f.kind === 'longtext') add(v);
			else if (f.kind === 'inline') add(typeof v === 'string' ? inlinePlain(v) : '');
			else if (f.kind === 'link') add((v as Obj | null | undefined)?.label);
			else if (!Array.isArray(v)) continue;
			else if (f.kind === 'lines' && !f.options) v.forEach(add);
			else if (f.kind === 'links') v.forEach((l) => add((l as Obj | null)?.label));
			else if (f.kind === 'items')
				for (const it of v as Obj[])
					walk(it, f.of ?? [], f.home ? f.home.href + String(it[f.home.by]) : null);
		}
	};
	walk(block as unknown as Obj, BLOCKS[block.type]?.fields ?? [], null);
	return out;
}

/**
 * "Edit these words" on a live page, when the words are kept in an editor of their own (a job's, in
 * Job wording): that editor's address, else null. The page's own words win, as a short word is often
 * in a job's text too. `meta` is the page as visitors read it.
 */
export function wordsHome(meta: PageMeta, section: string, words: string): string | null {
	const want = asRead(words);
	const block = meta.blocks.find((b) => b.id === section);
	if (!block || !want) return null;
	const said = saidIn(block).filter((s) => asRead(s.text).includes(want));
	return said.some((s) => !s.home) ? null : (said[0]?.home ?? null);
}

/** One place that says it: the page, the section by its heading, the words around it, its editor. */
export type Found = { page: string; section: string; text: string; href: string };
export type PageToSearch = { slug: string; label: string; meta: PageMeta };

/** The words around the first match, cut at spaces to about `max` letters. */
function around(text: string, want: string, max = 110): string {
	const flat = text.replace(/\s+/g, ' ').trim();
	if (flat.length <= max) return flat;
	const at = Math.max(0, asRead(flat).indexOf(want));
	let from = Math.max(0, Math.min(at - 30, flat.length - max));
	if (from) from = flat.indexOf(' ', from) + 1;
	const cut = flat.slice(from, from + max);
	const whole = from + max >= flat.length ? cut : cut.slice(0, cut.lastIndexOf(' '));
	return `${from ? '… ' : ''}${whole}${from + max < flat.length ? ' …' : ''}`;
}

/** Every place on the pages that says `query` (its words in any order), each with its editor's address. */
export function findOnPages(
	pages: PageToSearch[],
	query: string,
	max = 8
): { hits: Found[]; more: number } {
	const want = asRead(query);
	const each = want.split(' ');
	const all = new Map<string, Found>();
	if (want.length >= 3)
		for (const p of pages)
			for (const b of p.meta.blocks)
				for (const s of saidIn(b)) {
					const text = asRead(s.text);
					const whole = text.includes(want);
					if (!whole && !each.every((w) => text.includes(w))) continue;
					// What the editor looks for and selects: the phrase, else the longest word typed.
					const words = whole ? want : each.reduce((a, w) => (w.length > a.length ? w : a));
					const at = s.home ?? `/admin/pages/${p.slug}`;
					const ask = new URLSearchParams(s.home ? { words } : { section: b.id, words });
					// A job says the same thing on every page it is on: once is enough.
					const key = s.home ? `${s.home}|${text}` : `${p.slug}|${b.id}|${text}`;
					if (!all.has(key))
						all.set(key, {
							page: p.label,
							section: sectionName(b) || BLOCKS[b.type].label,
							text: around(s.text, whole ? want : words),
							href: `${at}?${ask}`
						});
				}
	const hits = [...all.values()];
	return { hits: hits.slice(0, max), more: Math.max(0, hits.length - max) };
}
