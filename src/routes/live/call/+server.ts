// The caller's actions, all behind `live.call`: start, standby, go, back, take over, end (and
// taking an End back within two minutes), the heartbeat, clearing a problem flag and the show
// report. The person is always `locals.rota`.
// Go and standby say which item the screen believed was on, so a double tap or a retry cannot
// skip one. Nothing here touches the rota, confirmations, training or the Sheet.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import {
	back,
	clearFlag,
	endRun,
	go,
	heartbeat,
	resumeRun,
	saveReport,
	setStandby,
	startRun,
	takeOver,
	type LiveResult
} from '#lib/server/live.js';
import { plannedService } from '#lib/server/live-plan.js';
import { jsonBody, pushLive } from '#lib/server/live-route.js';
import { liveState } from '#lib/server/live-view.js';
import { sundayShelved } from '#lib/sunday-shelf.js';
import type { RequestHandler } from './$types';

const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 80) : '');
const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : -1);

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const { rota } = requireCan(locals, 'live.call', url);
	const body = await jsonBody(request);
	const viewer = { rota, roles: locals.roles };
	const reply = async (ok: boolean, message = '') =>
		json({ ok, message, state: await liveState(env.DB, viewer) });
	const done = (r: LiveResult) => {
		if (!r.ok) return reply(false, r.message);
		pushLive(r.run.rev);
		return reply(true);
	};
	const id = text(body.runId);

	switch (body.action) {
		case 'start': {
			// Shelved (sunday-shelf.ts): no run can begin, so nothing downstream ever sees one.
			if (sundayShelved('live-run'))
				return reply(false, 'Calling a service from the hub is switched off.');
			// The row and the service; a tab left open on an older version sends the service alone.
			const plan = await plannedService(env.DB, rota, text(body.key) || text(body.service));
			if (!plan) return reply(false, 'There is no such service on the rota today.');
			// Never another service's order in its place.
			const { order } = plan;
			if (!order)
				return reply(false, 'There is no order to call. Plan it on the service page first.');
			return done(await startRun(env.DB, rota, { ...plan, order }));
		}
		case 'standby': {
			const target = body.target === null ? null : int(body.target);
			return done(await setStandby(env.DB, rota, id, int(body.from), target));
		}
		case 'go':
			return done(await go(env.DB, rota, id, int(body.from), int(body.to)));
		case 'back':
			return done(await back(env.DB, rota, id, int(body.from)));
		case 'takeover':
			return done(await takeOver(env.DB, rota, id, text(body.expected)));
		case 'end':
			return done(await endRun(env.DB, rota, id));
		case 'resume':
			return done(await resumeRun(env.DB, rota, id));
		case 'report':
			return done(await saveReport(env.DB, rota, id, body));
		case 'beat': {
			const r = await heartbeat(env.DB, rota, id);
			if (r.wasAway) pushLive();
			return reply(r.ok);
		}
		case 'clear-flag': {
			const ok = await clearFlag(env.DB, rota, text(body.flagId), false);
			if (ok) pushLive();
			return reply(ok);
		}
		default:
			return reply(false, 'Unknown action.');
	}
};
