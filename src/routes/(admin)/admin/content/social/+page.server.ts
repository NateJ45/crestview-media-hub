// Social lists: the eight lists (five checklists, hooks, caption formulas, posting rules).
// Layout guards do not cover the load, so it checks 'social.manage' itself.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import { requireAnyCan } from '#lib/server/guards.js';
import { getSocialDoc } from '#lib/server/social-lists.js';
import { ALL_SOCIAL_LISTS } from '#lib/social-lists.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	// Main lists need social.manage; the youth lists need social.youth.approve and the switch on.
	requireAnyCan(locals, ['social.manage', 'social.youth.approve'], url);
	const youthOn = await youthAccountOn(env.DB);
	const mayYouth = youthOn && can(locals.roles, 'social.youth.approve');
	const mayMain = can(locals.roles, 'social.manage');
	if (!mayMain && !mayYouth) error(404, 'Not found');
	const visible = ALL_SOCIAL_LISTS.filter((l) => (l.youth ? mayYouth : mayMain));
	const lists = await Promise.all(
		visible.map(async (l) => {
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
