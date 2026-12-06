// The sermon series calendar for leaders (docs/REFERENCE.md "Sunday prep"): each series with its Sundays,
// preachers (first names), art due date and status, and the finished artwork as a library
// picture. App-owned in D1; archive, never delete. Every action checks 'prep.manage' again.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import {
	archiveSeries,
	listSeries,
	prepChoices,
	restoreSeries,
	saveSeries
} from '#lib/server/prep.js';
import { PREP_PROBLEM_WORDS } from '#lib/prep.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'prep.manage', url);
	const [series, choices] = await Promise.all([
		listSeries(env.DB, { includeArchived: true }),
		prepChoices(env.DB, 'image', can(locals.roles, 'media.upload'))
	]);
	return { today: todayIso(), series, choices };
};

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'prep.manage', url);
		const f = await request.formData();
		const raw = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
		const r = await saveSeries(env.DB, url.searchParams.get('id') ?? '', raw, rota);
		if (!r.ok) return fail(400, { message: PREP_PROBLEM_WORDS[r.problem], values: raw });
		return { saved: r.value.id };
	},
	archive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'prep.manage', url);
		const ok = await archiveSeries(env.DB, url.searchParams.get('id') ?? '', rota);
		if (!ok) return fail(404, { message: PREP_PROBLEM_WORDS.missing });
		return { archived: true };
	},
	restore: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'prep.manage', url);
		const ok = await restoreSeries(env.DB, url.searchParams.get('id') ?? '', rota);
		if (!ok) return fail(404, { message: PREP_PROBLEM_WORDS.missing });
		return { restored: true };
	}
};
