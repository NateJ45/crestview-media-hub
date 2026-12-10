// Shapes a published item for the Team news list and post page: the words the list filters and
// searches (plain text, no markup), its cover picture, and whether the post names the reader's
// own job or service. Pure; the audience rule itself stays `fitsReader` (announcements.ts) and
// the cover rule `coverViews` (news-cover.ts).
import { parseWiki, plainText } from '#lib/editor/index.js';
import type { NewsItem, Reader } from '#lib/announcements.js';
import { excerptOf } from '#lib/news-view.js';
import type { CoverView } from './news-cover.js';

/** What the list and the post draw of a cover: the address and the picture's own words. */
export type CoverShown = Pick<CoverView, 'src' | 'alt' | 'width' | 'height'>;

/** One row of the list: no body markup, just what the page needs to draw and search. */
export function listRow(n: NewsItem, reader: Reader, cover: CoverShown | null = null) {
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
		cover,
		minutes: n.minutes,
		forMe: !reader.seesAll && (reader.jobs.has(n.audience) || reader.services.has(n.audience))
	};
}
