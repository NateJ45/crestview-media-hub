// The First Sunday pack for the person signed in, with their own planned day beside it. Also
// the newcomer's three posts from My Sundays: hide the welcome, show it again (Undo) and
// "How was it?". The person is always locals.rota; every load and action re-checks.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { TRAINING_INFO } from '#lib/admin-info.js';
import { PACK_TEAMS, isPackTeam } from '#lib/first-sunday.js';
import { feedLinks } from '#lib/server/calendar-feed.js';
import { getMeta, listPeople, todayIso } from '#lib/server/db.js';
import { livePack } from '#lib/server/first-sunday.js';
import { requireCan } from '#lib/server/guards.js';
import {
	answerHow,
	coordinatorNames,
	dismissWelcome,
	myTeams,
	planFor
} from '#lib/server/newcomer.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'team.enter', url);
	const [teams, plan, meta, people, calendar] = await Promise.all([
		myTeams(env.DB, rota),
		planFor(env.DB, rota),
		getMeta(env.DB),
		listPeople(env.DB),
		feedLinks(env, env.DB, rota, url).catch(() => null)
	]);
	const asked = url.searchParams.get('team');
	const team = isPackTeam(asked) ? asked : teams[0];
	return {
		pack: await livePack(env.DB, team),
		teams: PACK_TEAMS,
		plan:
			plan && plan.date >= todayIso()
				? {
						date: plan.date,
						jobLabel: TRAINING_INFO[plan.job].job,
						job: plan.job,
						buddy: plan.buddy
					}
				: null,
		// First names only, as the Setup tab names them.
		coordinators: coordinatorNames(meta?.setup?.coordinators, people),
		calendar: !!calendar
	};
};

export const actions: Actions = {
	hide: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		await dismissWelcome(env.DB, rota);
		return { ok: true };
	},
	// Undo of "Hide this".
	show: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		await env.DB.prepare(`UPDATE newcomer_welcome SET dismissed_at = NULL WHERE person = ?`)
			.bind(rota)
			.run();
		return { ok: true };
	},
	how: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		const f = await request.formData();
		const r = await answerHow(
			env.DB,
			rota,
			{ feel: f.get('feel'), note: String(f.get('note') ?? '') },
			todayIso()
		);
		return r.ok ? { ok: true, message: r.message } : fail(r.status, { message: r.message });
	}
};
