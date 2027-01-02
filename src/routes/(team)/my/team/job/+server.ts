// One job and who can do it, for its panel on People (/my/team/people?open=): GET only, read only,
// fetched when a leader of that job's team opens it. What it holds and for whom: `jobDesk`
// (src/lib/server/job-desk.ts).
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { jobDesk } from '#lib/server/job-desk.js';
import { marksTeams } from '#lib/server/person-edit.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!marksTeams(locals.roles).length) requireCan(locals, 'rota.edit', url);
	const key = (url.searchParams.get('job') ?? '').trim();
	const desk =
		key && key.length <= 80 ? await jobDesk(env.DB, key, locals.roles, todayIso()) : null;
	if (!desk) error(404, 'That job is not one of yours.');
	return json(desk, { headers: { 'cache-control': 'private, no-store' } });
};
