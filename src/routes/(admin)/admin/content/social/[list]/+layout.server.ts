// The list pane beside a social lists editor (ui/ListPane): the four lists, live or
// built-in. Never reads params, so moving between lists does not run it again. Layout guards
// do not cover loads: this checks 'social.manage' itself.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { getSocialDoc } from '#lib/server/social-lists.js';
import { SOCIAL_LISTS } from '#lib/social-lists.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'social.manage', url);
	const pane = await Promise.all(
		SOCIAL_LISTS.map(async (l) => {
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
