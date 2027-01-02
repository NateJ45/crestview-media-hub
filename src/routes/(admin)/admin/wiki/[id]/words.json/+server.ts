// A guide's own words, for "Edit" on the guide itself (docs/REFERENCE.md "Guides", "Edit on the
// guide"): GET gives the title, summary and Markdown with the stamp they were read at, POST
// publishes them. It is the full editor's Publish with fewer fields: the same people
// (`canEditGuideIn`, the worship leader's Band and booth only), the same stale check and the same
// history row, with its note worked out from what changed. Everything else about the guide (its
// area, jobs, symptoms, who to ask) stays as it is. A guide with a saved draft, an archived one
// and one never published open in the full editor instead (`full`), so nobody's unpublished words
// go live by accident.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { getPageById, listPages, publishPage } from '#lib/server/wiki.js';
import { changeNote } from '#lib/wiki/change-note.js';
import type { WikiPage } from '#lib/wiki/types.js';
import { canEditGuideIn } from '#lib/worship-access.js';
import type { RequestHandler } from './$types';

const answer = (body: Record<string, unknown>, status = 200) =>
	json(body, { status, headers: { 'cache-control': 'no-store' } });
const GONE = 'That guide is not there any more.';

/** The guide, only for someone who may edit it. */
async function mine(locals: App.Locals, id: string, url: URL): Promise<WikiPage> {
	requireCan(locals, 'worship.guides', url);
	const page = await getPageById(env.DB, id);
	if (!page) error(404, GONE);
	if (!canEditGuideIn(locals.roles, page.area))
		error(403, 'You can change the Band and booth guides only.');
	return page;
}
const needsFull = (p: WikiPage) => !!(p.hasDraft || p.neverPublished || p.archivedAt);
const toFull = () =>
	answer(
		{ ok: false, full: true, message: 'This guide has changes that are not published yet.' },
		409
	);

export const GET: RequestHandler = async ({ params, locals, url }) => {
	const page = await mine(locals, params.id, url);
	if (needsFull(page)) return toFull();
	const links = (await listPages(env.DB))
		.filter((p) => p.area !== 'course' && p.id !== page.id)
		.map((p) => ({ id: p.id, title: p.title, href: `/wiki/${p.slug}` }));
	const { title, summary, body, updatedAt: base } = page;
	return answer({ ok: true, title, summary, body, base, links });
};

const FIELDS = ['title', 'summary', 'body', 'base'] as const;

export const POST: RequestHandler = async ({ params, locals, url, request }) => {
	const { rota } = requireCan(locals, 'worship.guides', url);
	const page = await mine(locals, params.id, url);
	if (needsFull(page)) return toFull();
	const sent = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!sent || !FIELDS.every((k) => typeof sent[k] === 'string'))
		return answer({ ok: false, message: 'The words did not come through. Try again.' }, 400);
	const { title, summary, body, base } = sent as Record<(typeof FIELDS)[number], string>;
	const note = changeNote(page, { title, summary, body });
	if (!note) return answer({ ok: true, unchanged: true, base: page.updatedAt });
	const { area, jobs, symptoms, ask } = page;
	const r = await publishPage(
		env.DB,
		page.id,
		{ title, summary, body, area, jobs, symptoms, ask },
		rota,
		base,
		{ note }
	);
	if (r.ok) return answer({ ok: true, base: r.page.updatedAt });
	if (r.reason === 'invalid')
		return answer(
			{
				ok: false,
				message: Object.values(r.errors).filter(Boolean).join(' ') || 'Check the words.'
			},
			400
		);
	if (r.reason === 'not-found') return answer({ ok: false, message: GONE }, 404);
	const who = page.updatedBy || 'Someone';
	return answer(
		{
			ok: false,
			message: `${who} changed this guide while you were writing. Your words are still here: copy what you need, then open the guide again.`
		},
		409
	);
};
