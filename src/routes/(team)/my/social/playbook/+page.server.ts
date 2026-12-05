// The playbook (docs/REFERENCE.md "Social desk"): who we speak to, our voice and the team's posting rules,
// all editable social lists (social.manage edits them in the hub). A reading page for anyone on
// the desk (social.read); layout guards do not cover loads, so it checks the capability itself.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { getSocialLists } from '#lib/server/social-lists.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'social.read', url);
	const lists = await getSocialLists(env.DB);
	return {
		canManage: can(locals.roles, 'social.manage'),
		audiences: lists.audiences,
		voice: lists.voice,
		policy: lists.policy
	};
};
