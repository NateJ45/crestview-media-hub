// First stop after the emailed link: offer a passkey, unless this person already has one.
import { redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { safeNext } from '#lib/server/access.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const next = safeNext(url.searchParams.get('next'));
	const row = await env.DB.prepare(`SELECT count(*) AS n FROM passkey WHERE userId = ?`)
		.bind(locals.user!.id)
		.first<{ n: number }>();
	if ((row?.n ?? 0) > 0) redirect(303, next);
	return { next };
};
