// What "Edit the title", "Clear this service" and "Delete this service" open with, and the services
// deleted from days to come, read only then (docs/REFERENCE.md "Title, clear and delete"). Leaders
// only; names only of the teams they lead.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { isServiceDate } from '#lib/service-page.js';
import { bandOn } from '#lib/server/band-rota.js';
import { requireShared } from '#lib/server/guards.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { actData } from '#lib/server/service-acts-read.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireShared(locals, 'services.edit', url);
	const date = url.searchParams.get('date') ?? '';
	const band = bandOn(await getHubSettings(env.DB));
	return json(await actData(env.DB, locals.roles, isServiceDate(date) ? date : '', band), {
		headers: { 'cache-control': 'private, no-store' }
	});
};
