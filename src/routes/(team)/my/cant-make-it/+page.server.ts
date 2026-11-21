// "I can't make it" for one row (?id=). My Sundays opens the same form as a sheet or dialog;
// this page is where it posts, and what shows without scripts.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { getMeta, getService, listChecklists, todayIso } from '#lib/server/db.js';
import { cantMakeIt } from '#lib/server/team-actions.js';
import { teamDeps } from '#lib/server/team-env.js';
import { toCard } from '#lib/server/team-sundays.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	const id = url.searchParams.get('id') ?? '';
	const [row, meta, lists] = await Promise.all([
		getService(env.DB, id),
		getMeta(env.DB),
		listChecklists(env.DB)
	]);
	const today = todayIso();
	return {
		id,
		card:
			row && row.date >= today
				? toCard(row, locals.rota!, meta?.setup ?? null, lists, today)
				: null,
		coordinators: meta?.setup?.coordinators ?? ''
	};
};

export const actions: Actions = {
	default: async ({ locals, request }) => {
		const f = await request.formData();
		const id = String(f.get('id') ?? '');
		const note = String(f.get('note') ?? '');
		const r = await cantMakeIt(teamDeps(), locals.rota!, id, note, todayIso());
		if (!r.ok) return fail(409, { id, note, message: r.message, current: r.current ?? null });
		return { id, sent: true };
	}
};
