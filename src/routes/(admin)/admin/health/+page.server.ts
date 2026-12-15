// Rota health: each person's load for a year against the year before, the bench per job,
// the recruiting goal and the decisions list (docs/REFERENCE.md "Rota health"). Coordinators and admins
// only (`health.read`); church staff see the no-names numbers on /admin/staff.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { arrivalBoard } from '#lib/server/arrivals.js';
import { overviewOnce } from '#lib/server/rail.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import {
	addDecision,
	archiveDecision,
	healthData,
	listDecisions,
	parseDecision,
	parseGoal,
	saveGoal,
	updateDecision
} from '#lib/server/rota-health.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'health.read', url);
	depends('rota:data');
	const year = Number(url.searchParams.get('year')) || undefined;
	const today = todayIso();
	const mayRota = can(locals.roles, 'rota.read');
	const [health, decisions, confirm, arrivals] = await Promise.all([
		healthData(env.DB, today, year),
		listDecisions(env.DB),
		// "Who has confirmed" and "Here at the booth" used to sit on the Needs you page; they are
		// facts about the team, so they are here now (docs/DESIGN.md "Coordinator overview").
		mayRota
			? overviewOnce(locals, env.DB, today)
					.then((o) => o.confirmCard)
					.catch(() => null)
			: null,
		mayRota && arrivalsOn(env) ? arrivalBoard(env.DB, today).catch(() => null) : null
	]);
	return { ...health, decisions, confirm, arrivals };
};

export const actions: Actions = {
	// Layout loads do not guard form actions, so each one checks the capability itself.
	goal: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'health.read', url);
		const parsed = parseGoal(await request.formData());
		if ('problem' in parsed) return fail(400, { form: 'goal', ...parsed });
		const r = await saveGoal(env.DB, parsed.goal, rota);
		if (!r.ok) return fail(409, { form: 'goal', problem: 'That did not save. Try again.' });
		return { form: 'goal', message: 'Goal saved.' };
	},
	decision: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'health.read', url);
		const f = await request.formData();
		const id = String(f.get('id') ?? '');
		const parsed = parseDecision(f);
		if ('problem' in parsed) return fail(400, { form: 'decision', id, ...parsed });
		const r = id
			? await updateDecision(env.DB, id, parsed, rota)
			: await addDecision(env.DB, parsed, rota);
		if (!r.ok) return fail(409, { form: 'decision', id, problem: 'That did not save. Try again.' });
		return { form: 'decision', id, message: id ? 'Decision updated.' : 'Decision added.' };
	},
	archiveDecision: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'health.read', url);
		const id = String((await request.formData()).get('id') ?? '');
		const r = await archiveDecision(env.DB, id, rota);
		if (!r.ok)
			return fail(404, { form: 'decision', id, problem: 'That decision is not there any more.' });
		return { form: 'decision', id, message: 'Decision archived.' };
	}
};
