// The list pane beside a social lists editor (ui/ListPane): the four lists, live or
// built-in. Never reads params, so moving between lists does not run it again. Layout guards
// do not cover loads: this checks 'social.manage' itself.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import { requireAnyCan } from '#lib/server/guards.js';
import { getSocialDoc } from '#lib/server/social-lists.js';
import { ALL_SOCIAL_LISTS } from '#lib/social-lists.js';
import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url }) => {
	requireAnyCan(locals, ['social.manage', 'social.youth.approve'], url);
	const mayYouth = (await youthAccountOn(env.DB)) && can(locals.roles, 'social.youth.approve');
	const mayMain = can(locals.roles, 'social.manage');
	if (!mayMain && !mayYouth) error(404, 'Not found');
	const visible = ALL_SOCIAL_LISTS.filter((l) => (l.youth ? mayYouth : mayMain));
	const pane = await Promise.all(
		visible.map(async (l) => {
			const doc = await getSocialDoc(env.DB, l.key);
			const changes = Boolean(doc && (!doc.published || doc.hasChanges));
			return {
				key: l.key,
				href: `/admin/content/social/${l.key}`,
				title: l.title,
				badge: changes
					? ({ label: 'Changes', tone: 'warn' } as const)
					: doc?.published
						? ({ label: 'Live', tone: 'ok' } as const)
						: ({ label: 'Built-in', tone: 'neutral' } as const)
			};
		})
	);
	return { pane };
};
