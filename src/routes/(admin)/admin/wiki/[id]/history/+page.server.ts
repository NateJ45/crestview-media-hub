// A guide's history: every saved version, one to look at (with a line diff against the
// current words), and restore. A restore adds a new version; nothing is ever overwritten.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { getPageById, getRevision, listRevisions, restoreRevision } from '#lib/server/wiki.js';
import { collapseDiff, diffLines, diffStats } from '#lib/editor/diff.js';
import { parseWiki } from '#lib/editor/markdown.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals }) => {
	requireCan(locals, 'guides.edit', url);
	const page = await getPageById(env.DB, params.id);
	if (!page) error(404, 'That guide is not there. It may have been removed.');
	const revisions = await listRevisions(env.DB, page.id);
	const wanted = Number(url.searchParams.get('rev'));
	const rev =
		Number.isInteger(wanted) && wanted > 0 ? await getRevision(env.DB, page.id, wanted) : null;
	const diff = rev ? diffLines(page.body, rev.body) : [];
	return {
		page: { id: page.id, slug: page.slug, title: page.title, archivedAt: page.archivedAt },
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
		const { rota } = requireCan(locals, 'guides.edit', url);
		const revId = Number((await request.formData()).get('rev'));
		if (!Number.isInteger(revId) || revId <= 0) return fail(400, { message: 'No version given.' });
		const r = await restoreRevision(env.DB, params.id, revId, rota);
		if (r.ok)
			return {
				ok: true,
				message: 'Restored. It is now the current version, and the old one is still in the list.'
			};
		return fail(404, { message: 'That version is not there any more. Reload the page.' });
	}
};
