// What the "Add a service" and "Change this service" panels open with, read only then
// (docs/REFERENCE.md "Making services"). Leaders only, and no name is in it.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { isServiceDate } from '#lib/service-page.js';
import { todayIso } from '#lib/server/db.js';
import { requireShared } from '#lib/server/guards.js';
import { makeData } from '#lib/server/service-make.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireShared(locals, 'services.edit', url);
	const date = url.searchParams.get('date') ?? '';
	return json(await makeData(env.DB, locals.roles, todayIso(), isServiceDate(date) ? date : ''), {
		headers: { 'cache-control': 'private, no-store' }
	});
};
