// The JSON door for team rooms (docs/CHAT-PLAN.md step 2, docs/REFERENCE.md "Team chat"):
//   GET   ?room=<id>[&thread=<root id>][&pins=1]  the room's messages (or one reply thread, or its
//         pins), first names only, what this person may do, and a short signed socket ticket.
//   POST  {op, room, ...}: post (body, replyTo, ref: an inline reply), takedown, hide, unhide, read, react (id, emoji,
//         on), pin (id, on), emoji (a picker use, for the Recent row), report (id, reason: to
//         the leaders only; nothing reaches the room or the writer), move (id: a picture, to the
//         media library as a draft; leaders only). Pictures post through /my/chat/pictures.
// The person is always `locals`. Every call re-derives access from the room id through
// `accessForRoom` (src/lib/server/chat.ts); every refusal is the same plain 404.
import { error, json } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { BODY_WORDS, PICTURE_WORDS, POST_WORDS, REPORT_WORDS, isRoomId } from '#lib/chat.js';
import {
	accessForRoom,
	chatTicket,
	listPins,
	markRead,
	movePictureToLibrary,
	notifyChat,
	postMessage,
	react,
	readMessages,
	reportMessage,
	setHidden,
	setPinned,
	takeDown,
	useEmoji,
	viewerOf
} from '#lib/server/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { chatPeople, messagePeople } from '#lib/server/chat-people.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const noStore = { 'cache-control': 'private, no-store' };

async function gate(locals: App.Locals, room: unknown, url: URL) {
	if (!locals.role || !isRoomId(room)) error(404, 'Not found');
	requireCan(locals, 'chat.read', url);
	const viewer = viewerOf(locals);
	const access = await accessForRoom(env.DB, viewer, room);
	if (!access.ok) error(404, 'Not found');
	return { viewer, access };
}

export const GET: RequestHandler = async ({ locals, url }) => {
	const { viewer, access } = await gate(locals, url.searchParams.get('room'), url);
	// Each writer's opaque id and chip, from the team directory (chat-people.ts). Never a name key.
	const people = messagePeople(
		await chatPeople(env.DB, viewer, env.BETTER_AUTH_SECRET ?? '').catch(() => new Map())
	);
	if (url.searchParams.get('pins') === '1')
		return json({ pins: await listPins(env.DB, viewer, access, people) }, { headers: noStore });
	const root = Number(url.searchParams.get('thread') ?? 0);
	const view = await readMessages(env.DB, viewer, access, 0, {
		root: Number.isSafeInteger(root) && root > 0 ? root : undefined,
		people
	});
	return json(
		{
			...view,
			room: access.roomId,
			mayPost: access.mayPost,
			react: access.react,
			moderate: access.moderate,
			oversee: access.oversee,
			pin: access.pin,
			ticket: await chatTicket(env, access.roomId)
		},
		{ headers: noStore }
	);
};

export const POST: RequestHandler = async ({ locals, request, url }) => {
	if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
		error(415, 'JSON only');
	const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const { viewer, access } = await gate(locals, b?.room, url);
	const bad = (message: string, status = 400) => json({ message }, { status, headers: noStore });
	const change = (r: { ok: boolean; roomId?: string; rev?: number }) => {
		if (!r.ok || !r.roomId) return bad(POST_WORDS.gone, 400);
		waitUntil(notifyChat(env, r.roomId, r.rev ?? 0));
		return json({ ok: true }, { headers: noStore });
	};
	switch (b?.op) {
		case 'post': {
			const r = await postMessage(env.DB, viewer, access, b.body, new Date(), {
				replyTo: b.replyTo ?? undefined,
				ref: b.ref ?? undefined,
				adminEmails: env.ADMIN_EMAILS
			});
			if (!r.ok)
				return bad(
					r.reason === 'picture'
						? PICTURE_WORDS[r.problem]
						: r.reason === 'rate' || r.reason === 'closed' || r.reason === 'gone'
							? POST_WORDS[r.reason]
							: BODY_WORDS[r.reason],
					r.reason === 'rate' ? 429 : 400
				);
			waitUntil(notifyChat(env, access.roomId, r.rev));
			return json({ ok: true, id: r.id }, { headers: noStore });
		}
		case 'takedown':
			return change(await takeDown(env.DB, viewer, Number(b.id)));
		case 'hide':
		case 'unhide':
			return change(await setHidden(env.DB, viewer, Number(b.id), b.op === 'hide'));
		case 'react':
			return change(await react(env.DB, viewer, Number(b.id), b.emoji, b.on !== false));
		case 'pin':
			return change(await setPinned(env.DB, viewer, Number(b.id), b.on !== false));
		case 'report': {
			// Report to the leaders: nothing reaches the room, the writer or anyone's phone.
			const r = await reportMessage(env.DB, viewer, Number(b.id), b.reason);
			if (!r.ok) return bad(REPORT_WORDS[r.reason], r.reason === 'limit' ? 429 : 400);
			return json(
				{ ok: true, message: r.already ? REPORT_WORDS.already : REPORT_WORDS.sent },
				{ headers: noStore }
			);
		}
		case 'move': {
			// A leader copies a picture into the media library as a draft (step 5). The picture's
			// own room is checked again inside; the library's release rules apply from there.
			const r = await movePictureToLibrary(env.DB, env.MEDIA, viewer, b.id);
			if (!r.ok) return bad(r.message);
			return json(
				{ ok: true, message: 'Added to the media library as a draft. Fill in its details there.' },
				{ headers: noStore }
			);
		}
		case 'read':
			await markRead(env.DB, viewer, access, Number(b.last));
			return json({ ok: true }, { headers: noStore });
		case 'emoji':
			await useEmoji(env.DB, viewer, b.emoji);
			return json({ ok: true }, { headers: noStore });
		default:
			return bad('Unknown request');
	}
};
