// The game layer for the frame (docs/PERFORMANCE.md, DESIGN.md "Game layer").
// GET: the person's own level and ring plus any moment not yet shown. The team layout no longer
// reads it (about 15 reads on every page); the frame asks for it once the page is drawn
// (`xpRailStore`). Own numbers only, never cached.
// POST: "I have seen my level and badges", the one write the game layer makes besides the reward
// choice. The server derives the level and the earned badges itself (nothing in the body is
// trusted), and the stored level only goes up. JSON only, like the other in-app posts.
// A body of `{ "quiet": true | false }` is the Celebrations switch instead: the person's own
// choice to keep the moment cards away (wave 2.4). With it on, GET answers with no moment at
// all, so nothing is drawn; XP, badges and the For you rows are untouched.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireAcademy } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { loadXp, markXpSeen, railSlice, setXpQuiet } from '#lib/server/xp.js';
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
		{ ...railSlice(p), moment: p.quiet ? { level: null, badges: [] } : p.moment, quiet: p.quiet },
		{ headers: { 'cache-control': 'private, no-store' } }
	);
};

export const POST: RequestHandler = async ({ locals, url, request }) => {
	requireAcademy(locals, url);
	const w = who(locals);
	const body = (await request.json().catch(() => null)) as { quiet?: unknown } | null;
	if (typeof body?.quiet === 'boolean') {
		await setXpQuiet(env.DB, w.person, body.quiet);
		// Turning them off from a moment also puts that moment away for good.
		if (!body.quiet) return json({ ok: true, quiet: false });
	}
	const p = await loadXp(locals, env.DB, w);
	await markXpSeen(env.DB, w.person, p.level.def.level, p.earned);
	return json({ ok: true, quiet: body?.quiet === true });
};
