// All content: one list of everything the reader may edit, grouped by where people see it.
// Rows the reader cannot edit are never loaded (not hidden by the page): the registry is
// filtered by capability first, and only those rows get a status query.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { CONTENT_GROUPS, contentFor } from '#lib/content-registry.js';
import { rowState } from '#lib/content-list.js';
import { loadContentStatus } from '#lib/server/content-status.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'content.list', url);
	depends('rota:data');
	const items = contentFor(locals.roles);
	const status = await loadContentStatus(env.DB, items);
	const groups = CONTENT_GROUPS.map((g) => ({
		key: g.key,
		label: g.label,
		rows: items
			.filter((i) => i.group === g.key)
			.map((i) => ({
				id: i.id,
				name: i.name,
				hint: i.hint,
				href: i.href,
				by: status[i.id]?.by ?? null,
				at: status[i.id]?.at ?? null,
				unpublished: status[i.id]?.unpublished ?? false,
				// The editors' own state word, and a plan on the public pages.
				rowState: rowState(status[i.id]?.state ?? null, status[i.id]?.scheduled ?? false)
			}))
	})).filter((g) => g.rows.length > 0);
	return { groups, total: items.length };
};
