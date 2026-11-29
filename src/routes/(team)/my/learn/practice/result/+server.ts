// Saves one finished round to the signed-in person's own results (never a form field). Drill
// scores come from the browser and are only clamped: they feed a small, capped, private XP.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { recordRound } from '#lib/server/practice.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url, request }) => {
	requireCan(locals, 'practice.play', url);
	const body = (await request.json().catch(() => null)) as {
		drill?: unknown;
		score?: unknown;
	} | null;
	const r = await recordRound(env.DB, personKey(locals), body?.drill, body?.score);
	if (!r.ok) error(400, r.message);
	return json(r);
};
