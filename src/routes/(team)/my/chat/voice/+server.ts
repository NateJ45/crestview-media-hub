// Voice rooms (docs/REFERENCE.md "Team chat", "Voice"; server/chat-voice.ts). The page's only door to a call:
//   GET  ?rooms=<id,id>[&in=<id>]  who is in each room's call (first names, opaque ids), whether
//                                  voice is resting this month, the STUN server, the person's open
//                                  mic choice, and a socket ticket for the room they are in.
//   POST {op, room, ...}           join (offer in, answer out), pull, answer, drop, beat, leave,
//                                  and prefs (open mic). JSON only.
// A 404 unless teamChat and chatVoice are on, both Realtime secrets are set and this person has
// chat.voice; every op but leave and prefs re-checks the room's door (`voiceAccess`). SFU session
// ids never reach the page.
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { isRoomId } from '#lib/chat.js';
import { chatTicket, viewerOf } from '#lib/server/chat.js';
import {
	ICE_SERVERS,
	RESTING_WORDS,
	getOpenMic,
	isMid,
	isSdp,
	setOpenMic,
	voiceAccess,
	voiceAnswer,
	voiceBeat,
	voiceDrop,
	voiceJoin,
	voiceLeave,
	voiceList,
	voicePull,
	voiceStatus
} from '#lib/server/chat-voice.js';
import { requireCan } from '#lib/server/guards.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const noStore = { 'cache-control': 'private, no-store' };
const nf = () => error(404, 'Not found');

async function gate(locals: App.Locals, url: URL) {
	if (!locals.role) nf();
	requireCan(locals, 'chat.voice', url);
	const viewer = viewerOf(locals);
	const status = await voiceStatus(env.DB, env, viewer);
	if (!status.on) nf();
	return { viewer, status };
}

export const GET: RequestHandler = async ({ locals, url }) => {
	const { viewer, status } = await gate(locals, url);
	const ids = (url.searchParams.get('rooms') ?? '').split(',').filter(isRoomId);
	const inRoom = url.searchParams.get('in') ?? '';
	const [rooms, openMic] = await Promise.all([
		voiceList(env.DB, env, viewer, ids).catch(() => ({})),
		getOpenMic(env.DB, viewer)
	]);
	const ticket =
		inRoom && (await voiceAccess(env.DB, env, viewer, inRoom))
			? await chatTicket(env, inRoom)
			: null;
	return json(
		{
			rooms,
			resting: status.resting ? RESTING_WORDS : null,
			ice: ICE_SERVERS,
			openMic,
			ticket
		},
		{ headers: noStore }
	);
};

export const POST: RequestHandler = async ({ locals, url, request }) => {
	const { viewer } = await gate(locals, url);
	const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!b || typeof b.op !== 'string') error(400, 'Bad request');
	if (b.op === 'prefs') {
		await setOpenMic(env.DB, viewer, b.openMic === true);
		return json({ ok: true }, { headers: noStore });
	}
	if (!isRoomId(b.room)) nf();
	const room = String(b.room);
	if (b.op === 'leave') {
		await voiceLeave(env.DB, env, viewer, room).catch(() => {});
		return json({ ok: true }, { headers: noStore });
	}
	const access = await voiceAccess(env.DB, env, viewer, room);
	if (b.op === 'beat') {
		const r = await voiceBeat(env.DB, env, viewer, room, b.muted === true, access);
		return json(r.in ? r : { ...r, words: r.reason === 'resting' ? RESTING_WORDS : null }, {
			headers: noStore
		});
	}
	if (!access) nf();
	if (b.op === 'join') {
		if (!isSdp(b.sdp) || !isMid(b.mid)) error(400, 'Bad request');
		const r = await voiceJoin(env.DB, env, viewer, room, b.sdp, b.mid);
		if (!r.ok)
			return json(
				{
					ok: false,
					reason: r.reason,
					words:
						r.reason === 'resting'
							? RESTING_WORDS
							: r.reason === 'full'
								? 'This call is full. Try again in a little while.'
								: 'Voice could not connect. Try again in a moment.'
				},
				{ status: r.reason === 'failed' ? 502 : 409, headers: noStore }
			);
		return json(
			{ ok: true, sdp: r.sdp, ticket: await chatTicket(env, room) },
			{ headers: noStore }
		);
	}
	if (b.op === 'pull') {
		const r = await voicePull(env.DB, env, viewer, room, b.have);
		return json(r, { status: r.ok ? 200 : 409, headers: noStore });
	}
	if (b.op === 'answer') {
		if (!isSdp(b.sdp)) error(400, 'Bad request');
		const ok = await voiceAnswer(env.DB, env, viewer, room, b.sdp);
		return json({ ok }, { status: ok ? 200 : 409, headers: noStore });
	}
	if (b.op === 'drop') {
		const ok = await voiceDrop(env.DB, env, viewer, room, b.mids);
		return json({ ok }, { headers: noStore });
	}
	error(400, 'Bad request');
};
