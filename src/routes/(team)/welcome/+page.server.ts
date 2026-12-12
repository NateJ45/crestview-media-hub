// First stop after signing in: offer a passkey, unless this person already has one or this is
// a shared computer (no passkey there; say how the session ends instead).
import { redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { safeNext } from '#lib/server/access.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const next = safeNext(url.searchParams.get('next'), '/start');
	if (locals.shared) return { next, shared: true };
	const row = await env.DB.prepare(`SELECT count(*) AS n FROM passkey WHERE userId = ?`)
		.bind(locals.user!.id)
		.first<{ n: number }>();
	if ((row?.n ?? 0) > 0) redirect(303, next);
	return { next, shared: false };
};
