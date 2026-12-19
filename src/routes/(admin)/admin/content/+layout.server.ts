// All content's rows, loaded once for the list page and for the pane beside every editor under
// /admin/content (DESIGN.md "List pane", "All content and its editors"). Rows the reader cannot
// edit are never loaded (not hidden by the page): the registry is filtered by capability first,
// and only those rows get a status query. Never reads params, so moving between editors does not
// run it again; saving in an editor re-runs it, so the pane's chips stay true. Layout guards do not
// cover loads: this checks 'content.list' itself.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { CONTENT_GROUPS, contentFor } from '#lib/content-registry.js';
import { rowState } from '#lib/content-list.js';
import { loadContentStatus } from '#lib/server/content-status.js';
import { reachesAll } from '#lib/team-reach.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	requireCan(locals, 'content.list', url);
	const items = contentFor(locals.roles);
	// Who last changed a kind, and when, is worked out over every team's things: never for a leader of
	// a team added in the hub only, who has no say in the other teams' (team-reach.ts).
	const status = reachesAll(locals.roles, 'content.list')
		? await loadContentStatus(env.DB, items)
		: {};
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
	return { contentGroups: groups, contentTotal: items.length };
};
