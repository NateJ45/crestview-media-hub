// The JSON door for one "Talk about this" thread (docs/CHAT-PLAN.md, docs/REFERENCE.md "Team chat"):
//   GET   the messages (first names only), the room's counter, what this person may do and a short
//         signed ticket to watch the room's counter on the socket. ?after=<id> asks for newer ones.
//   POST  {op:'post'|'takedown'|'hide'|'unhide'|'read'|'report', ...} (report: id, reason, to the
//         leaders only). The person is always `locals`.
// Every refusal is the same plain 404: the switch off, an outsider, an under-18 while chatMinors is
// off, a thing that does not exist. Access is re-derived from the thing the thread is about on
// every call (src/lib/server/chat.ts); nothing here trusts the page.
import { error, json } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { POST_WORDS, BODY_WORDS, PICTURE_WORDS, REPORT_WORDS } from '#lib/chat.js';
import {
	chatTicket,
	markRead,
	notifyChat,
	postMessage,
	readMessages,
	reportMessage,
	setHidden,
	takeDown,
	threadRoomAccess,
	viewerOf,
	type RoomAccess
} from '#lib/server/chat.js';
import type { RequestHandler } from './$types';

export const prerender = false;

async function gate(locals: App.Locals, kind: string, id: string) {
	if (!locals.role) error(404, 'Not found');
	const viewer = viewerOf(locals);
	const access: RoomAccess = await threadRoomAccess(env.DB, viewer, kind, id);
	if (!access.ok) error(404, 'Not found');
	return { viewer, access };
}

const noStore = { 'cache-control': 'private, no-store' };

export const GET: RequestHandler = async ({ locals, params, url }) => {
	const { viewer, access } = await gate(locals, params.kind, params.id);
	const after = Number(url.searchParams.get('after') ?? 0);
	const view = await readMessages(env.DB, viewer, access, Number.isSafeInteger(after) ? after : 0);
	return json(
		{
			...view,
			room: access.roomId,
			mayPost: access.mayPost,
			react: access.react,
			moderate: access.moderate,
			oversee: access.oversee,
			ticket: await chatTicket(env, access.roomId)
		},
		{ headers: noStore }
	);
};

export const POST: RequestHandler = async ({ locals, params, request }) => {
	if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
		error(415, 'JSON only');
	const { viewer, access } = await gate(locals, params.kind, params.id);
	const b = (await request.json().catch(() => null)) as {
		op?: unknown;
		body?: unknown;
		id?: unknown;
		last?: unknown;
		reason?: unknown;
	} | null;
	const bad = (message: string, status = 400) => json({ message }, { status, headers: noStore });
	const change = (r: { ok: boolean; roomId?: string; rev?: number }) => {
		if (!r.ok || !r.roomId) return bad(POST_WORDS.gone, 400);
		waitUntil(notifyChat(env, r.roomId, r.rev ?? 0));
		return json({ ok: true }, { headers: noStore });
	};
	switch (b?.op) {
		case 'post': {
			const r = await postMessage(env.DB, viewer, access, b.body);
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
		case 'report': {
			// Report to the leaders: nothing reaches the room, the writer or anyone's phone.
			const r = await reportMessage(env.DB, viewer, Number(b.id), b.reason);
			if (!r.ok) return bad(REPORT_WORDS[r.reason], r.reason === 'limit' ? 429 : 400);
			return json(
				{ ok: true, message: r.already ? REPORT_WORDS.already : REPORT_WORDS.sent },
				{ headers: noStore }
			);
		}
		case 'read':
			await markRead(env.DB, viewer, access, Number(b.last));
			return json({ ok: true }, { headers: noStore });
		default:
			return bad('Unknown request');
	}
};
