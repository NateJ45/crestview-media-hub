// The coordinators' list of guides: the tree, move, archive, and the archived list.
// Layout loads do not guard form actions, so every action checks the role again. 'worship.guides'
// is the way in; without the wider 'guides.edit' (the worship leader) only the `worship` area
// ("Band and booth") is listed, and every action refuses a guide, or a guide with pages under
// it, outside that area (canTouchSubtree).
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { archivePage, buildTree, listPages, movePage, restorePage } from '#lib/server/wiki.js';
import { flattenTree, placeToPosition } from '#lib/wiki/tree-edit.js';
import { canEditGuideIn, canTouchSubtree, guidesLimitedToWorship } from '#lib/worship-access.js';
import type { Actions, PageServerLoad } from './$types';

const OUTSIDE = 'You can change the Band and booth guides only.';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'worship.guides', url);
	const [live, archived] = await Promise.all([
		listPages(env.DB, { includeUnpublished: true }),
		listPages(env.DB, { archived: true })
	]);
	const mine = (p: { area: string }) => canEditGuideIn(locals.roles, p.area);
	return {
		rows: flattenTree(buildTree(live.filter(mine))),
		archived: archived
			.filter(mine)
			.sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? '')),
		limited: guidesLimitedToWorship(locals.roles)
	};
};

const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

const guides = (n: number) => `${n} ${n === 1 ? 'guide' : 'guides'}`;

export const actions: Actions = {
	move: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'worship.guides', url);
		const form = await request.formData();
		const id = text(form, 'id');
		const parentId = text(form, 'parent') || null;
		const place = text(form, 'place');
		const pages = await listPages(env.DB, { includeUnpublished: true });
		const page = pages.find((p) => p.id === id);
		if (!page) return fail(404, { message: 'That guide is not there any more. Reload the page.' });
		// The guide, what is under it, and the page it goes under must all be in an area they may edit.
		const parent = parentId ? pages.find((p) => p.id === parentId) : null;
		if (
			!canTouchSubtree(locals.roles, pages, id) ||
			(parent && !canEditGuideIn(locals.roles, parent.area))
		)
			error(403, OUTSIDE);
		const r = await movePage(
			env.DB,
			id,
			parentId,
			placeToPosition(pages, id, parentId, place),
			rota
		);
		if (!r.ok) {
			const words = {
				'not-found': 'That guide is not there any more. Reload the page.',
				'no-parent': 'The guide you picked to put it under is not there any more.',
				cycle: 'A guide cannot go under itself or under one of its own pages.'
			}[r.reason];
			return fail(400, { message: words });
		}
		const where = parentId
			? `under "${pages.find((p) => p.id === parentId)?.title}"`
			: 'at the top level';
		return { ok: true, message: `Moved "${page.title}" ${where}.` };
	},

	archive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'worship.guides', url);
		const id = text(await request.formData(), 'id');
		const pages = await listPages(env.DB, { includeUnpublished: true });
		const rows = flattenTree(buildTree(pages));
		const row = rows.find((r) => r.page.id === id);
		if (!row) return fail(404, { message: 'That guide is not there any more. Reload the page.' });
		if (!canTouchSubtree(locals.roles, pages, id)) error(403, OUTSIDE);
		if (!(await archivePage(env.DB, id, rota)))
			return fail(404, { message: 'That guide is not there any more. Reload the page.' });
		const extra = row.below ? `, with ${guides(row.below)} under it` : '';
		return {
			ok: true,
			message: `Archived "${row.page.title}"${extra}. You can bring it back from Archived guides below.`
		};
	},

	restore: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'worship.guides', url);
		const id = text(await request.formData(), 'id');
		const gone = await listPages(env.DB, { archived: true });
		const archived = gone.find((p) => p.id === id);
		if (archived && !canTouchSubtree(locals.roles, gone, id)) error(403, OUTSIDE);
		if (!archived || !(await restorePage(env.DB, id, rota)))
			return fail(404, { message: 'That guide is not in the archive any more. Reload the page.' });
		return { ok: true, message: `Brought back "${archived.title}".` };
	}
};
