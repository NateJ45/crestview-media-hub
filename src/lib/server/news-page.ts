// Shapes a published item for the Team news list and post page: the words the list filters and
// searches (plain text, no markup), the first picture, and whether the post names the reader's
// own job or service. Pure; the audience rule itself stays `fitsReader` (announcements.ts).
import { parseWiki, plainText, type ParsedDoc } from '#lib/editor/index.js';
import type { NewsItem, Reader } from '#lib/announcements.js';
import { excerptOf } from '#lib/news-view.js';

/** The first picture in a body, or null. Only src values the editor already vetted. */
export function firstPicture(doc: ParsedDoc): string | null {
	for (const b of doc.blocks) if (b.t === 'image') return b.src;
	return null;
}

/** One row of the list: no body markup, just what the page needs to draw and search. */
export function listRow(n: NewsItem, reader: Reader) {
	const doc = parseWiki(n.body);
	const text = plainText(doc);
	return {
		slug: n.slug,
		title: n.title,
		audience: n.audience,
		pinned: n.pinned,
		publishedAt: n.publishedAt,
		by: n.by,
		unread: n.unread,
		text,
		excerpt: excerptOf(text),
		picture: firstPicture(doc),
		forMe: !reader.seesAll && (reader.jobs.has(n.audience) || reader.services.has(n.audience))
	};
}
