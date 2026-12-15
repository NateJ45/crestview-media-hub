// The receiver has seen their new thanks (their list on Progress). Only their own rows.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { markThanksSeen } from '#lib/server/thanks.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'thanks.receive', url);
	await markThanksSeen(env.DB, rota);
	return json({ ok: true });
};
