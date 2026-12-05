// Post a message with one picture (team chat step 5, docs/REFERENCE.md "Team chat"). A same-origin
// multipart POST: `room`, `file`, optional `body` (the caption), `replyTo`, `ref` (an inline
// reply), `alt` (the writer's own words) and `spoiler` ('1': tap to show). The person is
// `locals`; access is `accessForRoom` again; the picture's real type is read from its bytes, its
// location is stripped before it reaches R2 (`postMessage`), and the same per-person limit holds.
// Answers JSON like /my/chat/api; every refusal of the room itself is the same plain 404.
import { error, json } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { BODY_WORDS, MAX_PICTURE_BYTES, PICTURE_WORDS, POST_WORDS, isRoomId } from '#lib/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { accessForRoom, notifyChat, postMessage, viewerOf } from '#lib/server/chat.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const noStore = { 'cache-control': 'private, no-store' };

export const POST: RequestHandler = async ({ locals, request, url }) => {
	if (!locals.role) error(404, 'Not found');
	requireCan(locals, 'chat.post', url);
	if (!request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data'))
		error(415, 'A picture form only');
	// Refuse an oversized body before reading it all (the browser shrinks pictures first).
	const length = Number(request.headers.get('content-length') ?? 0);
	if (length > MAX_PICTURE_BYTES + 64 * 1024)
		return json({ message: PICTURE_WORDS.big }, { status: 413, headers: noStore });
	const form = await request.formData().catch(() => null);
	const room = form?.get('room');
	if (!form || !isRoomId(room)) error(404, 'Not found');
	const viewer = viewerOf(locals);
	const access = await accessForRoom(env.DB, viewer, room);
	if (!access.ok) error(404, 'Not found');
	const file = form.get('file');
	if (!(file instanceof File))
		return json({ message: PICTURE_WORDS.unread }, { status: 400, headers: noStore });
	if (file.size > MAX_PICTURE_BYTES)
		return json({ message: PICTURE_WORDS.big }, { status: 413, headers: noStore });
	const replyTo = form.get('replyTo');
	const r = await postMessage(env.DB, viewer, access, form.get('body') ?? '', new Date(), {
		replyTo: replyTo ? replyTo : undefined,
		ref: form.get('ref') ?? undefined,
		adminEmails: env.ADMIN_EMAILS,
		picture: {
			bytes: new Uint8Array(await file.arrayBuffer()),
			bucket: env.MEDIA,
			alt: form.get('alt') ?? '',
			spoiler: form.get('spoiler') === '1'
		}
	});
	if (!r.ok) {
		const message =
			r.reason === 'picture'
				? PICTURE_WORDS[r.problem]
				: r.reason === 'rate' || r.reason === 'closed' || r.reason === 'gone'
					? POST_WORDS[r.reason]
					: BODY_WORDS[r.reason];
		return json({ message }, { status: r.reason === 'rate' ? 429 : 400, headers: noStore });
	}
	waitUntil(notifyChat(env, access.roomId, r.rev));
	return json({ ok: true, id: r.id }, { headers: noStore });
};
