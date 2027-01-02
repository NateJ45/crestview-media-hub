// Who the help cards can name today (docs/FEATURE-RULES.md "Gear, faults and panic cards"): asked for
// by the page once it is open, never part of its data, because /my/help is a page a phone keeps and
// this answer may hold a number. Never kept anywhere (`no-store`; not in `isSavedPath`).
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { viewerOf } from '#lib/server/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { helpPeople } from '#lib/server/help-people.js';
import { currentRun } from '#lib/server/live.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'gear.read', url);
	const run = await currentRun(env.DB);
	return json(
		await helpPeople(env.DB, viewerOf(locals), {
			salt: env.BETTER_AUTH_SECRET ?? '',
			run: run?.state === 'live' ? run : null
		}),
		{ headers: { 'cache-control': 'private, no-store' } }
	);
};
