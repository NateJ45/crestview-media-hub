// What the leaders' sermon series editor shares between /my/series and the old address
// /admin/prep/series (now a 308 that still takes posts from a tab left open): every series with
// its art and its Sundays (archived ones too), and Save, Archive and Bring back. App-owned in D1;
// archive, never delete. Every action checks 'prep.manage' again (layout guards do not cover
// actions). The artwork is picked from the media library (pictures already went through
// `stripLocation` when they were uploaded), never uploaded here. For anyone without 'prep.manage'
// the editor's data is not sent at all.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import {
	archiveSeries,
	listSeries,
	prepChoices,
	restoreSeries,
	saveSeries
} from '#lib/server/prep.js';
import { PREP_PROBLEM_WORDS } from '#lib/prep.js';

/** The editor's data, or null for anyone who may not manage the series (nothing is sent). */
export async function loadSeriesManage(locals: App.Locals, url: URL) {
	if (!can(locals.roles, 'prep.manage')) return null;
	requireCan(locals, 'prep.manage', url);
	const [series, choices] = await Promise.all([
		listSeries(env.DB, { includeArchived: true }),
		prepChoices(env.DB, 'image', can(locals.roles, 'media.upload'))
	]);
	return { series, choices };
}

type Ev = { request: Request; locals: App.Locals; url: URL };

export const seriesActions = {
	save: async ({ request, locals, url }: Ev) => {
		const { rota } = requireCan(locals, 'prep.manage', url);
		const f = await request.formData();
		const raw = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
		const r = await saveSeries(env.DB, url.searchParams.get('id') ?? '', raw, rota);
		if (!r.ok) return fail(400, { message: PREP_PROBLEM_WORDS[r.problem], values: raw });
		return { saved: r.value.id };
	},
	archive: async ({ locals, url }: Ev) => {
		const { rota } = requireCan(locals, 'prep.manage', url);
		const ok = await archiveSeries(env.DB, url.searchParams.get('id') ?? '', rota);
		if (!ok) return fail(404, { message: PREP_PROBLEM_WORDS.missing });
		return { archived: true };
	},
	restore: async ({ locals, url }: Ev) => {
		const { rota } = requireCan(locals, 'prep.manage', url);
		const ok = await restoreSeries(env.DB, url.searchParams.get('id') ?? '', rota);
		if (!ok) return fail(404, { message: PREP_PROBLEM_WORDS.missing });
		return { restored: true };
	}
};
