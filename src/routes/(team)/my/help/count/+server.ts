// Guided fixes' two endings, sent as JSON { key }: "walk.fixed" or "walk.grab". Counts only;
// who sent it is never stored (usage_counts). Any other key is refused.
import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { recordUse } from '#lib/server/usage.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'gear.read', url);
	const body = (await request.json().catch(() => null)) as { key?: unknown } | null;
	if (typeof body?.key !== 'string' || !body.key.startsWith('walk.'))
		return json({ ok: false }, { status: 400 });
	const ok = await recordUse(env.DB, body, todayIso(), personKey(locals));
	return json({ ok }, { status: ok ? 200 : 400 });
};
