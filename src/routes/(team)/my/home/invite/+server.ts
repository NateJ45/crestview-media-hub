// The three presses on an invitation on home (docs/TEAMS-PLAN.md "Try something new"): "I'm
// interested" (an `interests` row, nothing emailed, nothing to the Sheet), "Take it back" (the
// row is kept with `withdrawn_at`) and "Not now" (a `home_marks` row that hides that invitation
// for 12 weeks). POST only, JSON only. The person is always the viewer's key, never a field of
// the request; the capability is checked here, not by the page. Off while teamFocus is off (404).
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { isInviteKey } from '#lib/invites.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { homeTeams } from '#lib/server/home-data.js';
import { inviteMarkKey, moveMarkForward } from '#lib/server/home-marks.js';
import { teamFocusOnFor } from '#lib/server/hub-settings.js';
import { expressInterest, withdrawInterest } from '#lib/server/interests.js';
import { personKey } from '#lib/server/person-key.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'team.enter', url);
	if (!(await teamFocusOnFor(env.DB))) error(404, 'Not found');
	const person = personKey(locals);
	if (!person) error(400, 'Nothing to record.');
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const key = body?.key;
	if (!body || !isInviteKey(key)) error(400, 'Nothing to record.');
	switch (body.action) {
		case 'interested': {
			// Nobody on a youth team is invited to anything (a rule of the plan, kept here too).
			const teams = await homeTeams(
				env.DB,
				{ rota: locals.rota ?? '', email: locals.user?.email ?? '', roles: locals.roles },
				todayIso()
			);
			if (teams.some((t) => t.team === 'youth')) error(403, 'Not open to you.');
			const r = await expressInterest(env.DB, person, key);
			return json({ ok: r.ok, already: !!r.already });
		}
		case 'withdraw':
			return json({ ok: true, withdrawn: await withdrawInterest(env.DB, person, key) });
		case 'notnow':
			await moveMarkForward(env.DB, person, inviteMarkKey(key), 'not-now');
			return json({ ok: true });
		default:
			error(400, 'Nothing to record.');
	}
};
