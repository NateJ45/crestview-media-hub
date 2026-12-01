// Training links: the four lists (Learn guides, Creative lessons, Brush up, Churchfront picks).
// Layout guards do not cover the load, so it checks 'training.edit' itself.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { getLinksDoc } from '#lib/server/training-links.js';
import { LINK_LISTS } from '#lib/training-links.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'training.edit', url);
	const lists = await Promise.all(
		LINK_LISTS.map(async (l) => {
			const doc = await getLinksDoc(env.DB, l.key);
			return {
				key: l.key,
				title: l.title,
				hint: l.hint,
				where: l.where,
				live: Boolean(doc?.published),
				unpublished: Boolean(doc && (!doc.published || doc.hasChanges)),
				by: doc?.updatedBy ?? null,
				at: doc?.updatedAt ?? null
			};
		})
	);
	return { lists };
};
