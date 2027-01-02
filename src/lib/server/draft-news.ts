// After a quarter is copied into the Schedule, "Draft a Team news item": a DRAFT announcement
// with generic starting words, made through the same functions /admin/news uses. Never
// published, never emailed or pushed; the leader edits and publishes it in the news editor.
import { createAnnouncement } from './announcements.js';
import { saveDraft, type DocResult } from './documents.js';

export const DRAFT_NEWS_TITLE = 'The schedule for the next quarter';
export const DRAFT_NEWS_BODY =
	'The schedule for the next quarter is in. Have a look at your Sundays.';

/** Makes the draft for everyone, with the starting words. The caller checks `news.edit`. */
export async function draftRotaNews(
	db: D1Database,
	by: string,
	now = new Date()
): Promise<DocResult> {
	const made = await createAnnouncement(db, DRAFT_NEWS_TITLE, by, now, 'all');
	if (!made.ok) return made;
	return saveDraft(
		db,
		made.doc.id,
		{
			title: DRAFT_NEWS_TITLE,
			body: DRAFT_NEWS_BODY,
			meta: { audience: 'all', pinUntil: null }
		},
		by,
		now
	);
}
