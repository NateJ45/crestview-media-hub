// Tick changes from My checklist, sent as JSON: { ops: [{ serviceId, step, ticked, at }] }.
// The page sends them at once, or later from its offline queue; older changes lose.
import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { requireRole } from '#lib/server/guards.js';
import { applyTicks, cleanOp, type TickOp } from '#lib/server/team-ticks.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ locals, request, url }) => {
	const { rota } = requireRole(locals, 'volunteer', url);
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'bad json' }, { status: 400 });
	}
	const raw = (body as { ops?: unknown })?.ops;
	if (!Array.isArray(raw)) return json({ error: 'ops must be a list' }, { status: 400 });
	const ops = raw.map((o) => cleanOp(o)).filter((o): o is TickOp => o !== null);
	const r = await applyTicks(env.DB, rota, ops);
	return json({ ...r, rejected: r.rejected + (raw.length - ops.length) });
};
