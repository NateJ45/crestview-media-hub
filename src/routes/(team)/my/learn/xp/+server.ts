// "I have seen my level and badges": the one write the game layer makes besides the reward
// choice. The server derives the level and the earned badges itself (nothing in the body is
// trusted), and the stored level only goes up. JSON only, like the other in-app posts.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { loadXp, markXpSeen } from '#lib/server/xp.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'guides.read', url);
	const person = personKey(locals);
	const p = await loadXp(locals, env.DB, {
		person,
		rota: locals.rota ?? null,
		roles: locals.roles,
		today: todayIso()
	});
	await markXpSeen(env.DB, person, p.level.def.level, p.earned);
	return json({ ok: true });
};
