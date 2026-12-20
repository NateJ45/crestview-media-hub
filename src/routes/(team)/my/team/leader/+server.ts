// The leaders' part of a person's panel in the team directory (/my/team/people?who=): GET only, read
// only, `rota.read` (the People page's own capability), fetched by the panel when a leader opens
// someone, so the directory's load never reads `?who=` and a volunteer's page carries none of it.
// What it holds and what it never holds: `leaderGlance` (src/lib/server/people-glance.ts).
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { leaderGlance } from '#lib/server/people-glance.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'rota.read', url);
	const who = (url.searchParams.get('who') ?? '').trim();
	if (!who || who.length > 80) error(404, 'Nobody on the Roster has that name.');
	const glance = await leaderGlance(env.DB, who, todayIso(), {
		minors: can(locals.roles, 'minors.read')
	});
	if (!glance) error(404, 'Nobody on the Roster has that name.');
	return json(
		{ glance, signOff: can(locals.roles, 'rota.edit') },
		{ headers: { 'cache-control': 'private, no-store' } }
	);
};
