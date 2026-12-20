// The draft rota helper's server side, shared by Many weeks (`/my/schedule`: the Suggestions panel,
// `suggestions` and `suggestActions`) and by the old address `/admin/draft` (which forwards to Many
// weeks but keeps exporting `draftActions`, so a tab left open on the old build still posts).
// Reads and writes are the helper's own (rota-draft.ts): the plan is built on request and stored
// nowhere, and accepting a suggestion is one guarded fillOpenSlot per job. Never a write to D1 here.
// The saved practice rota (`av_draft`) has no screen any more; its three actions stay exported for
// old tabs and its table and rows are untouched.
import { fail } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { editActions } from '#lib/server/admin-route.js';
import { todayIso } from '#lib/server/db.js';
import { draftRotaNews } from '#lib/server/draft-news.js';
import { runApplyDraft } from '#lib/server/draft-run.js';
import { requireCan } from '#lib/server/guards.js';
import { acceptPicks, draftHelper, rangeOf } from '#lib/server/rota-draft.js';
import { requestPull } from '#lib/server/sync.js';

/** The most a single post accepts (one setSlot each, so a batch is bounded). */
export const MOST_PICKS = 12;

const deps = (rota: string) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
});

/**
 * The helper's suggestions for the next 4, 8 or 12 weeks, for the Suggestions panel. `rota.draft`
 * looks, and `canAccept` says whether this person may also put the names in (rota.edit).
 */
export async function suggestions(locals: App.Locals, url: URL) {
	requireCan(locals, 'rota.draft', url);
	const helper = await draftHelper(env.DB, todayIso(), rangeOf(url.searchParams.get('weeks')));
	return { helper, canAccept: can(locals.roles, 'rota.edit') };
}

/** One `pick` field per suggestion accepted: "serviceId|slot|name". At most `MOST_PICKS`. */
async function accept({ request, locals, url }: RequestEvent) {
	requireCan(locals, 'rota.draft', url);
	const { rota } = requireCan(locals, 'rota.edit', url);
	const picks = (await request.formData())
		.getAll('pick')
		.map(String)
		.slice(0, MOST_PICKS)
		.map((v) => {
			const [serviceId = '', slot = '', person = ''] = v.split('|');
			return { serviceId, slot, person };
		});
	const r = await acceptPicks(deps(rota), rota, picks, todayIso());
	return r.ok ? r : fail(409, { ...r });
}

/** The panel's action on `/my/schedule`: the same rules and the same write as the old `accept`. */
export const suggestActions = () => ({ suggestAccept: accept });

/**
 * The old Draft rota page's four actions, as they were, for `/admin/draft` (old tabs). The saved
 * practice rota's `draft`, `apply` and `newsDraft` are kept as they were; only `accept` is live.
 */
export const draftActions = () => ({
	// One Draft Rota cell, with the Sheet's `expected` check (rota.edit, as the Schedule).
	...editActions(['draft'], deps),
	apply: async ({ request, locals, url }: RequestEvent) => {
		requireCan(locals, 'rota.draft', url);
		const { rota } = requireCan(locals, 'rota.edit', url);
		const r = await runApplyDraft(await request.formData(), rota, deps(rota), todayIso());
		return r.ok
			? { run: 'apply', message: r.message }
			: fail(r.status, { run: 'apply', message: r.message });
	},
	// A DRAFT Team news item with generic words (never published or sent).
	newsDraft: async ({ locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'news.edit', url);
		const r = await draftRotaNews(env.DB, rota);
		return r.ok
			? { run: 'news', slug: r.doc.slug, message: 'A draft is ready. Nothing has been sent.' }
			: fail(400, { run: 'news', message: 'The news draft could not be made. Please try again.' });
	},
	accept
});
