// The two form actions that answer a "learn a job" ask, shared by the AV and Creative desks. Each
// checks, on the server, that the ask's job is this desk's team's and that the person may change
// that team's rota (rota.edit).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { OTHER_DESK, requireDesk } from './admin-route.js';
import { todayIso } from './db.js';
import { approveLearn, declineLearn, learnTeam } from './learn-requests.js';
import { teamDeps } from './team-env.js';
import type { LeaderTeam } from '#lib/capabilities.js';

interface ActionEvent {
	request: Request;
	locals: App.Locals;
	url: URL;
}

export function learnActions(desk: LeaderTeam) {
	async function mine({ request, locals, url }: ActionEvent) {
		const { rota } = requireDesk(locals, desk, url, 'rota.edit');
		const id = String((await request.formData()).get('learn') ?? '');
		return { rota, id, ok: (await learnTeam(env.DB, id)) === desk };
	}
	return {
		approveLearn: async (event: ActionEvent) => {
			const { rota, id, ok } = await mine(event);
			if (!ok) return fail(403, { message: OTHER_DESK });
			const r = await approveLearn(teamDeps(), rota, id, todayIso());
			return r.ok ? { message: r.message } : fail(r.status, { message: r.message });
		},
		declineLearn: async (event: ActionEvent) => {
			const { rota, id, ok } = await mine(event);
			if (!ok) return fail(403, { message: OTHER_DESK });
			const r = await declineLearn(env.DB, rota, id);
			return r.ok ? { message: r.message } : fail(409, { message: r.message });
		}
	};
}
