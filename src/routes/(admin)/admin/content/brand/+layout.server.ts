// The list pane beside the brand kit editors (ui/ListPane): the six lists, each live or built-in
// (the files shelf is a section of the Logos list, not a row here). Layout guards do not cover loads: this checks 'brand.edit' itself.
import { env } from 'cloudflare:workers';
import { BRAND_LISTS } from '#lib/brand.js';
import { getBrandDoc } from '#lib/server/brand.js';
import { requireCan } from '#lib/server/guards.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'brand.edit', url);
	const lists = await Promise.all(
		BRAND_LISTS.map(async (l) => {
			const doc = await getBrandDoc(env.DB, l.key);
			const changes = Boolean(doc && (!doc.published || doc.hasChanges));
			return {
				key: l.key as string,
				href: `/admin/content/brand/${l.key}`,
				title: l.title,
				badge: changes
					? ({ label: 'Changes', tone: 'warn' } as const)
					: doc?.published
						? ({ label: 'Live', tone: 'ok' } as const)
						: ({ label: 'Built-in', tone: 'neutral' } as const)
			};
		})
	);
	return { pane: lists };
};
