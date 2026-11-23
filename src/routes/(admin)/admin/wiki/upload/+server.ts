// Picture upload for the guide editor. Coordinators only; the browser has already shrunk the
// picture, and putAsset enforces the same size cap and checks the bytes look like the type.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { can } from '#lib/server/access.js';
import { putAsset } from '#lib/server/wiki.js';
import { WIKI_LIMITS } from '#lib/wiki/types.js';
import type { RequestHandler } from './$types';

const WORDS = {
	empty: 'That file is empty. Pick the picture again.',
	type: 'Use a PNG, JPEG, WebP, GIF or SVG picture.',
	'too-big': `That picture is over ${Math.round(WIKI_LIMITS.assetBytes / 1024)} KB even after shrinking. Try a smaller one.`,
	mismatch: 'That file does not look like the kind of picture it says it is. Try saving it again.'
} as const;

export const POST: RequestHandler = async ({ request, locals }) => {
	// 'worship.guides' holds everyone who has 'media.upload' plus the worship leader.
	if (!locals.user || !can(locals.roles, 'worship.guides'))
		return json({ ok: false, message: 'Only coordinators can add pictures.' }, { status: 403 });

	let file: File | null = null;
	try {
		const f = (await request.formData()).get('file');
		file = f instanceof File ? f : null;
	} catch {
		/* not a form: answered below */
	}
	if (!file) return json({ ok: false, message: 'No picture came through.' }, { status: 400 });
	// Refuse before reading a huge body into memory.
	if (file.size > WIKI_LIMITS.assetBytes)
		return json({ ok: false, message: WORDS['too-big'] }, { status: 413 });

	const r = await putAsset(
		env.DB,
		{ name: file.name, mime: file.type, bytes: new Uint8Array(await file.arrayBuffer()) },
		locals.rota ?? locals.user.name
	);
	if (!r.ok)
		return json(
			{ ok: false, message: WORDS[r.reason] },
			{ status: r.reason === 'too-big' ? 413 : 400 }
		);
	return json({ ok: true, url: r.url });
};
