// Guide search entries: one per page (summary and intro) plus one per h2 and h3 section.
// Ranking is the hub's one search engine (#lib/search/rank.ts); searchWiki is kept for the
// guides' own tests and callers. Pure functions.
import { parseWiki, sections } from '#lib/editor/markdown.js';
import { searchItems } from '#lib/search/rank.js';
import type { SearchEntry, SearchHit, WikiPage } from './types.js';

export { editDistance } from '#lib/search/rank.js';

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

/** Search the guide entries. Best first; at most two hits from any one page. */
export function searchWiki(entries: SearchEntry[], query: string, limit = 12): SearchHit[] {
	const items = entries.map((e) => ({
		kind: 'guide' as const,
		key: e.slug,
		href: `/wiki/${e.slug}`,
		title: e.title,
		heading: e.heading,
		text: e.text,
		keywords: e.symptoms,
		entry: e
	}));
	return searchItems(items, query, limit).map((h) => ({
		slug: h.entry.slug,
		anchor: h.entry.anchor ?? null,
		title: h.title,
		heading: h.heading ?? null,
		area: h.entry.area,
		snippet: h.snippet,
		marks: h.marks,
		score: h.score
	}));
}
