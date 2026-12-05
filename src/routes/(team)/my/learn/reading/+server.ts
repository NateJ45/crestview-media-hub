// Reading progress saves (docs/REFERENCE.md "Reading progress"): the reading tracker posts
// `{ page, percent, block, course? }` as JSON. The person is always personKey(locals), never a
// field; the page must be one the reader may open (saveReading checks). Own rows only.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { requireAcademy } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { saveReading } from '#lib/server/reading.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url, request }) => {
	requireAcademy(locals, url);
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false }, { status: 400 });
	}
	const r = await saveReading(env.DB, personKey(locals), locals.roles, body);
	if (!r.ok) return json({ ok: false }, { status: r.status });
	return json({ ok: true, percent: r.reading.percent, read: r.reading.readAt !== null });
};
