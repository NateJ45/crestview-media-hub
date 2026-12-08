// One-click unsubscribe (RFC 8058; docs/REFERENCE.md "Hub mail"). The mail app's form POST reaches
// the sidecar Worker, which passes the token here as JSON. No sign-in: the signed token is the whole
// authority, nothing is written before it verifies, and a POST only turns that one person's one
// setting off. A GET writes nothing: it goes to the page that asks.
import { redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { audit } from '#lib/server/db.js';
import { setStopped, verifyStopToken } from '#lib/server/mail-optout.js';
import { publicOrigin } from '#lib/server/origin.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
	const t = await verifyStopToken(env.LINK_SECRET, String(body?.token ?? ''));
	if (!t) return new Response('Not allowed', { status: 403 });
	await setStopped(env.DB, t.person, t.kind, true);
	// Who is never in the audit row: the setting only.
	await audit(env.DB, 'app', 'mail:stop', { kind: t.kind });
	return new Response('Stopped', { status: 200 });
};

export const GET: RequestHandler = ({ url }) => {
	const token = url.searchParams.get('token') ?? '';
	if (!/^[\w-]+\.[\w-]+$/.test(token)) return new Response('Not found', { status: 404 });
	redirect(302, `${publicOrigin(env) ?? ''}/go/stop/${token}`);
};
