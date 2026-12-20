// /admin/content/social moved onto Website and words (`/admin/content?show=social`, step 11, part 4).
// Same check as before (the main lists need `social.manage`, the youth lists `social.youth.approve`
// with the switch on; anyone else a 404), then a 308 with the query kept. A youth approver, who has no Website and words,
// goes to the first youth list instead. The list editors stay.
import { env } from 'cloudflare:workers';
import { error, redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { websiteWordsForward } from '#lib/leader-forwards.js';
import { requireAnyCan } from '#lib/server/guards.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireAnyCan(locals, ['social.manage', 'social.youth.approve'], url);
	const mayYouth = (await youthAccountOn(env.DB)) && can(locals.roles, 'social.youth.approve');
	if (!can(locals.roles, 'social.manage') && !mayYouth) error(404, 'Not found');
	// Someone who only approves youth posts has the youth lists and nothing else here (2026-12-19).
	if (!can(locals.roles, 'content.list')) redirect(307, '/admin/content/social/youth-check');
	redirect(308, websiteWordsForward(url, 'social'));
};
