// Upload one file for a message about to be sent (build A2, docs/REFERENCE.md "Team chat" "Files"). A
// same-origin POST whose body is the file itself (`application/octet-stream`, so a 50 MB video is
// never parsed as a form), with `x-chat-room`, `x-file-name` (URI-encoded) and, for a voice
// message, `x-voice: 1` and `x-duration-ms`. The person is `locals`; access is `accessForRoom`
// again; the name and the bytes must agree and programs never pass (`checkFile`); pictures and
// video lose location before R2 (`uploadAttachment`). The file waits, unseen and never served,
// until the message carrying its id is sent. Every refusal of the room itself is a plain 404.
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { isRoomId } from '#lib/chat.js';
import { FILE_WORDS, MAX_FILE_BYTES } from '#lib/chat-attach.js';
import { requireCan } from '#lib/server/guards.js';
import { accessForRoom, uploadAttachment, viewerOf } from '#lib/server/chat.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const noStore = { 'cache-control': 'private, no-store' };

export const POST: RequestHandler = async ({ locals, request, url }) => {
	if (!locals.role) error(404, 'Not found');
	requireCan(locals, 'chat.post', url);
	if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/octet-stream'))
		error(415, 'A file only');
	const room = request.headers.get('x-chat-room');
	if (!isRoomId(room)) error(404, 'Not found');
	const viewer = viewerOf(locals);
	const access = await accessForRoom(env.DB, viewer, room);
	if (!access.ok) error(404, 'Not found');
	// Refuse an oversized body before reading it.
	if (Number(request.headers.get('content-length') ?? 0) > MAX_FILE_BYTES)
		return json({ message: FILE_WORDS.big }, { status: 413, headers: noStore });
	let name = '';
	try {
		name = decodeURIComponent(request.headers.get('x-file-name') ?? '');
	} catch {
		name = '';
	}
	const buf = await request.arrayBuffer().catch(() => null);
	if (!buf) return json({ message: FILE_WORDS.unread }, { status: 400, headers: noStore });
	const r = await uploadAttachment(env.DB, env.MEDIA, viewer, access, {
		name,
		bytes: new Uint8Array(buf),
		voice: request.headers.get('x-voice') === '1',
		durationMs: request.headers.get('x-duration-ms')
	});
	if (!r.ok)
		return json(
			{ message: FILE_WORDS[r.problem] },
			{ status: r.problem === 'big' ? 413 : r.problem === 'daily' ? 429 : 400, headers: noStore }
		);
	return json(r, { headers: noStore });
};
