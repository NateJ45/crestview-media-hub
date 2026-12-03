// The game layer for the frame (docs/PERFORMANCE.md, DESIGN.md "Game layer").
// GET: the person's own level and ring plus any moment not yet shown. The team layout no longer
// reads it (about 15 reads on every page); the frame asks for it once the page is drawn
// (`xpRailStore`). Own numbers only, never cached.
// POST: "I have seen my level and badges", the one write the game layer makes besides the reward
// choice. The server derives the level and the earned badges itself (nothing in the body is
// trusted), and the stored level only goes up. JSON only, like the other in-app posts.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireAcademy } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { loadXp, markXpSeen, railSlice } from '#lib/server/xp.js';
import type { RequestHandler } from './$types';

const who = (locals: App.Locals) => ({
	person: personKey(locals),
	rota: locals.rota ?? null,
	roles: locals.roles,
	today: todayIso()
});

export const GET: RequestHandler = async ({ locals, url }) => {
	requireAcademy(locals, url);
	const p = await loadXp(locals, env.DB, who(locals));
	return json(
		{ ...railSlice(p), moment: p.moment },
		{ headers: { 'cache-control': 'private, no-store' } }
	);
};

export const POST: RequestHandler = async ({ locals, url }) => {
	requireAcademy(locals, url);
	const w = who(locals);
	const p = await loadXp(locals, env.DB, w);
	await markXpSeen(env.DB, w.person, p.level.def.level, p.earned);
	return json({ ok: true });
};
