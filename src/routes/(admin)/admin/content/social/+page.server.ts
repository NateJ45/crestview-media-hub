// Social lists: the eight lists (five checklists, hooks, caption formulas, posting rules).
// Layout guards do not cover the load, so it checks 'social.manage' itself.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { getSocialDoc } from '#lib/server/social-lists.js';
import { SOCIAL_LISTS } from '#lib/social-lists.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'social.manage', url);
	const lists = await Promise.all(
		SOCIAL_LISTS.map(async (l) => {
			const doc = await getSocialDoc(env.DB, l.key);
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
