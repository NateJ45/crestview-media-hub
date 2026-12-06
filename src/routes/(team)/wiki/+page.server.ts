// Guides home: the reader's own reading only (reading_progress, personKey), so the home can
// offer "Pick up where you left off" and tick the guides already read. Only guides in the tree
// the layout already built (live, published, not course lessons) are ever named, so a draft or
// an archived guide never reaches the page.
import { env } from 'cloudflare:workers';
import { personKey } from '#lib/server/person-key.js';
import { readingFor } from '#lib/server/reading.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const person = personKey(locals);
	if (!person) return { reading: { going: [], read: [] } };
	const { list } = await readingFor(env.DB, person);
	return {
		reading: {
			// Started and not finished, newest first; the page keeps those in the tree.
			going: list
				.filter((r) => !r.readAt && r.percent > 0)
				.map((r) => ({ pageId: r.pageId, percent: r.percent, at: r.updatedAt })),
			read: list.filter((r) => r.readAt).map((r) => r.pageId)
		}
	};
};
