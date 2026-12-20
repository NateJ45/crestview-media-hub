// "Email my leader" (docs/REFERENCE.md "Email my leader"): GET is what the form opens with, read only
// when it opens; POST sends one note. JSON, so another site can't post it. The person is always the
// signed-in one, never a guardian acting for a child, and no address is ever in an answer.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { requireNotActing } from '#lib/server/guards.js';
import { noteForm, sendNote, type Writer } from '#lib/server/leader-note.js';
import { personKey } from '#lib/server/person-key.js';
import type { RequestHandler } from './$types';

function writer(locals: App.Locals): Writer {
	requireNotActing(locals);
	const key = personKey(locals);
	if (!locals.user || !key) error(401, 'Please sign in first.');
	return { key, name: locals.rota?.trim() || locals.user.name || 'Someone', roles: locals.roles };
}
const headers = { 'cache-control': 'private, no-store' };

export const GET: RequestHandler = async ({ locals }) =>
	json(await noteForm(env.DB, env, writer(locals)), { headers });

export const POST: RequestHandler = async ({ locals, request }) => {
	const who = writer(locals);
	if (!(request.headers.get('content-type') ?? '').includes('application/json'))
		error(415, 'Please try again.');
	const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const text = (k: string) => (typeof b?.[k] === 'string' ? (b[k] as string) : '');
	const r = await sendNote(env.DB, env, who, {
		id: text('id'),
		about: text('about'),
		words: text('words')
	});
	return json(r, { status: r.ok ? 200 : 400, headers });
};
