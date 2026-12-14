// Every open job you could do, on its own page (flow audit package 9, round 2 finding 3): the
// Wednesday email's "Open jobs" lands here. It was an anchor on My Sundays, which sign-in drops
// and which is not there when nothing is open. Taking one is the same as on My Sundays
// (slot-offers.ts: you are on it at once; Undo posts to /my). The person is always locals.rota.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireRole } from '#lib/server/guards.js';
import { openJobsFor, takeSlot } from '#lib/server/slot-offers.js';
import { teamDeps } from '#lib/server/team-env.js';
import { currentTeamDay } from '#lib/server/team-sundays.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireRole(locals, 'volunteer', url);
	depends('rota:data');
	const from = await currentTeamDay(env.DB, todayIso());
	return { jobs: await openJobsFor(env.DB, rota, from) };
};

export const actions: Actions = {
	take: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const f = await request.formData();
		const input = { serviceId: String(f.get('id') ?? ''), slot: String(f.get('slot') ?? '') };
		const r = await takeSlot(teamDeps(), rota, input, todayIso());
		const data = { offerKey: `${input.serviceId}:${input.slot}`, message: r.message };
		return r.ok ? data : fail(409, data);
	}
};
