// Fold or open one sidebar group (src/lib/server/nav-groups.ts). A POST from the sidebar, never a
// GET. The person is always the viewer's key, never a field of the request.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { requireCan, requireRole } from '#lib/server/guards.js';
import { setNavGroup } from '#lib/server/nav-groups.js';
import { personKey } from '#lib/server/person-key.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	// The service page is for everyone who may read it, so a guest off the rota keeps its folds too.
	if (typeof body?.group === 'string' && body.group.startsWith('service:'))
		requireCan(locals, 'service.read', url);
	else requireRole(locals, 'volunteer', url);
	const person = personKey(locals);
	if (!person) error(400, 'Nothing to record.');
	if (!body || typeof body.group !== 'string' || typeof body.open !== 'boolean')
		error(400, 'Nothing to record.');
	if (!(await setNavGroup(env.DB, person, body.group, body.open))) error(400, 'Nothing to record.');
	return json({ ok: true });
};
