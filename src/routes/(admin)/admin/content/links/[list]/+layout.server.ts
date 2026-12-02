// The list pane beside a training-links editor (ui/ListPane): the four lists, live or
// built-in. Never reads params, so moving between lists does not run it again. Layout guards
// do not cover loads: this checks 'training.edit' itself.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { getLinksDoc } from '#lib/server/training-links.js';
import { LINK_LISTS } from '#lib/training-links.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'training.edit', url);
	const pane = await Promise.all(
		LINK_LISTS.map(async (l) => {
			const doc = await getLinksDoc(env.DB, l.key);
			const changes = Boolean(doc && (!doc.published || doc.hasChanges));
			return {
				key: l.key,
				href: `/admin/content/links/${l.key}`,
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
