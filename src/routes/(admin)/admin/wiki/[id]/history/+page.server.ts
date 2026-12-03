// A guide's history: every saved version, one to look at (with a line diff against the
// current words), and restore. A restore adds a new version and publishes it; nothing is ever
// overwritten.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { canEditGuideIn } from '#lib/worship-access.js';
import { getPageById, getRevision, listRevisions, restoreRevision } from '#lib/server/wiki.js';
import { collapseDiff, diffLines, diffStats } from '#lib/editor/diff.js';
import { parseWiki } from '#lib/editor/markdown.js';
import type { Actions, PageServerLoad } from './$types';

const OUTSIDE = 'You can change the Band and booth guides only.';

export const load: PageServerLoad = async ({ params, url, locals }) => {
	requireCan(locals, 'worship.guides', url);
	// The published words: versions here are what was published, so the diff is against them.
	const page = await getPageById(env.DB, params.id, { live: true });
	if (!page) error(404, 'That guide is not there. It may have been removed.');
	if (!canEditGuideIn(locals.roles, page.area)) error(403, OUTSIDE);
	const revisions = await listRevisions(env.DB, page.id);
	const wanted = Number(url.searchParams.get('rev'));
	const rev =
		Number.isInteger(wanted) && wanted > 0 ? await getRevision(env.DB, page.id, wanted) : null;
	const diff = rev ? diffLines(page.body, rev.body) : [];
	return {
		page: {
			id: page.id,
			slug: page.slug,
			title: page.title,
			archivedAt: page.archivedAt,
			hasDraft: !!page.hasDraft,
			neverPublished: !!page.neverPublished
		},
		revisions,
		// Newest first, so the first one is the version the guide has now.
		currentRevisionId: revisions[0]?.id ?? null,
		viewing: rev
			? {
					revision: rev,
					doc: parseWiki(rev.body),
					diff: collapseDiff(diff, 2),
					stats: diffStats(diff),
					sameAsNow: !diff.some((l) => l.kind !== 'same')
				}
			: null
	};
};

export const actions: Actions = {
	restore: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'worship.guides', url);
		const revId = Number((await request.formData()).get('rev'));
		if (!Number.isInteger(revId) || revId <= 0) return fail(400, { message: 'No version given.' });
		// The guide now, and the version being brought back (it carries its own area), must both be allowed.
		const [page, old] = await Promise.all([
			getPageById(env.DB, params.id),
			getRevision(env.DB, params.id, revId)
		]);
		if (page && !canEditGuideIn(locals.roles, page.area)) error(403, OUTSIDE);
		if (old && !canEditGuideIn(locals.roles, old.meta.area)) error(403, OUTSIDE);
		const r = await restoreRevision(env.DB, params.id, revId, rota);
		if (r.ok)
			return {
				ok: true,
				message: 'Restored. It is now the current version, and the old one is still in the list.'
			};
		return fail(404, { message: 'That version is not there any more. Reload the page.' });
	}
};
