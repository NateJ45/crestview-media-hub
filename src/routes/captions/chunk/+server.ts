// One piece of booth audio (WAV, about 6 seconds). Needs captions.run. The audio is read from the
// request, handed to the model and dropped: never stored, never logged. Answers are calm JSON.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { CAPTION_LIMITS } from '#lib/captions.js';
import { ingestChunk } from '#lib/server/captions.js';
import { requireCan } from '#lib/server/guards.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'captions.run', url);
	const run = url.searchParams.get('run') ?? '';
	const declared = Number(request.headers.get('content-length') ?? '0');
	if (declared > CAPTION_LIMITS.chunkBytes) {
		return json({ ok: false, reason: 'too-big' }, { status: 413 });
	}
	const audio = new Uint8Array(await request.arrayBuffer());
	const result = await ingestChunk(env.DB, env, run, audio);
	return json(result, { headers: { 'cache-control': 'no-store' } });
};
