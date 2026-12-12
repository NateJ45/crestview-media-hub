// The JSON door for team rooms (docs/CHAT-PLAN.md step 2, docs/REFERENCE.md "Team chat"):
//   GET   ?room=<id>[&thread=<root id>][&pins=1]  the room's messages (or one reply thread, or its
//         pins), first names only, what this person may do, and a short signed socket ticket.
//         &from=YYYY-MM-DD  "Jump to date": the first page of the room's messages from that church
//         day, oldest first, read only through the same door (build E).
//         &before=<id> history: up to 50 messages just before that one (a scroll up); &next=<id> the
//         50 after it; &around=<id> the page around one message (a link to an old one). The answer
//         says whether more (`older`, `newer`) lies either side. Same door, same checks.
//         &info=1  also what the room's page shows (name, what this person may do, draft, crew
//         ticket: server/chat-room-page.ts), so a room opens with one request; 404 for a thread
//         that has no page of its own.
//   POST  {op, room, ...}: post (body, replyTo, ref: an inline reply), takedown, hide, unhide, read, react (id, emoji,
//         on), pin (id, on), emoji (a picker use, for the Recent row), report (id, reason: to
//         the leaders only; nothing reaches the room or the writer), move (id: a picture, to the
//         media library as a draft; leaders only). Pictures post through /my/chat/pictures.
//   Build A2: post also takes files (ids uploaded through /my/chat/attach), poll and card; then
//         vote (id, option: null takes it back), suggest (id, label), closepoll (id), answer (id,
//         answer: yes|maybe|no, choice: a role or job), unpreview (id: the writer's own message),
//         transcript (file: a voice message's id; Whisper, "may be wrong", never in a DM).
//         GET &polls=1 lists the room's polls; GET &cards=1 the events and shoots a card can show.
// The person is always `locals`. Every call re-derives access from the room id through
// `accessForRoom` (src/lib/server/chat.ts); every refusal is the same plain 404.
import { error, json } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { POST_WORDS, REPORT_WORDS, isRoomId } from '#lib/chat.js';
import { CARD_WORDS, POLL_WORDS } from '#lib/chat-poll.js';
import { isDay } from '#lib/chat-hub.js';
import { allowedOrigins, publicOrigin } from '#lib/server/origin.js';
import type { AiBinding } from '#lib/server/worship-ai.js';
import {
	accessForRoom,
	answerCard,
	cardChoices,
	chatTicket,
	closePoll,
	listPolls,
	removePreview,
	storePreview,
	suggestOption,
	transcribeVoice,
	votePoll,
	listPins,
	markRead,
	markThreadRead,
	markUnreadFrom,
	movePictureToLibrary,
	notifyChat,
	postMessage,
	postRefusalWords,
	react,
	readMessages,
	reportMessage,
	setFollow,
	setHidden,
	setPinned,
	takeDown,
	useEmoji,
	viewerOf
} from '#lib/server/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { storeGroupMentions } from '#lib/server/chat-hub.js';
import { chatPeople, messagePeople } from '#lib/server/chat-people.js';
import { roomPageData } from '#lib/server/chat-room-page.js';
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
	if (url.searchParams.get('polls') === '1')
		return json({ polls: await listPolls(env.DB, access) }, { headers: noStore });
	if (url.searchParams.get('cards') === '1')
		return json({ cards: await cardChoices(env.DB, viewer) }, { headers: noStore });
	if (url.searchParams.get('pins') === '1')
		return json({ pins: await listPins(env.DB, viewer, access, people) }, { headers: noStore });
	const root = Number(url.searchParams.get('thread') ?? 0);
	const day = url.searchParams.get('from');
	const num = (k: string) => {
		const n = Number(url.searchParams.get(k) ?? 0);
		return Number.isSafeInteger(n) && n > 0 ? n : undefined;
	};
	const [view, info] = await Promise.all([
		readMessages(env.DB, viewer, access, 0, {
			root: Number.isSafeInteger(root) && root > 0 ? root : undefined,
			people,
			fromDay: isDay(day) ? day : undefined,
			before: num('before'),
			next: num('next'),
			around: num('around')
		}),
		url.searchParams.get('info') === '1'
			? roomPageData(env.DB, env.BETTER_AUTH_SECRET ?? '', locals, viewer, access)
			: undefined
	]);
	if (info === null) error(404, 'Not found');
	return json(
		{
			...view,
			...(info ? { info } : {}),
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
				adminEmails: env.ADMIN_EMAILS,
				files: b.files ?? undefined,
				poll: b.poll ?? undefined,
				card: b.card ?? undefined,
				hubOrigins: [...new Set([publicOrigin(env, url), ...allowedOrigins(env)])].filter(Boolean)
			});
			if (!r.ok) return bad(postRefusalWords(r), r.reason === 'rate' ? 429 : 400);
			waitUntil(notifyChat(env, access.roomId, r.rev));
			// Build C: @camera, @this-sunday-crew, @leaders... reach only people this room lets in.
			if (typeof b.body === 'string' && b.body.includes('@'))
				waitUntil(
					storeGroupMentions(env.DB, viewer, access, r.id, b.body, env.ADMIN_EMAILS).catch(() => 0)
				);
			// The link's card is fetched once, after the answer, never on a page GET.
			if (r.previewUrl) {
				const link = r.previewUrl;
				waitUntil(
					storePreview(env.DB, env.MEDIA, access.roomId, link).then(async (rev) => {
						if (rev) await notifyChat(env, access.roomId, rev);
					})
				);
			}
			// "Also send to <room>" in a thread: the reply is copied into the room, as an inline reply
			// to the thread's first message. Same door, same checks, its own rate count.
			const root = Number(b.replyTo);
			if (b.alsoSend === true && Number.isSafeInteger(root) && root > 0) {
				const copy = await postMessage(env.DB, viewer, access, b.body, new Date(), {
					ref: root,
					adminEmails: env.ADMIN_EMAILS
				});
				if (copy.ok) waitUntil(notifyChat(env, access.roomId, copy.rev));
			}
			return json({ ok: true, id: r.id }, { headers: noStore });
		}
		case 'follow': {
			const ok = await setFollow(env.DB, viewer, access, Number(b.root), b.on !== false);
			return ok ? json({ ok: true }, { headers: noStore }) : bad(POST_WORDS.gone, 400);
		}
		case 'threadread': {
			await markThreadRead(env.DB, viewer, access, Number(b.root), Number(b.last));
			return json({ ok: true }, { headers: noStore });
		}
		case 'vote': {
			const option = b.option === null || b.option === undefined ? null : Number(b.option);
			const r = await votePoll(env.DB, viewer, access, Number(b.id), option);
			if (!r.ok) return bad(POLL_WORDS[r.reason]);
			waitUntil(notifyChat(env, r.roomId, r.rev));
			return json({ ok: true }, { headers: noStore });
		}
		case 'suggest': {
			const r = await suggestOption(env.DB, viewer, access, Number(b.id), b.label);
			if (!r.ok) return bad(POLL_WORDS[r.reason]);
			waitUntil(notifyChat(env, r.roomId, r.rev));
			return json({ ok: true }, { headers: noStore });
		}
		case 'closepoll': {
			const r = await closePoll(env.DB, viewer, access, Number(b.id));
			if (!r.ok) return bad(POLL_WORDS[r.reason]);
			waitUntil(notifyChat(env, r.roomId, r.rev));
			return json({ ok: true }, { headers: noStore });
		}
		case 'answer': {
			const r = await answerCard(env.DB, viewer, access, Number(b.id), b.answer, b.choice);
			if (!r.ok) return bad(CARD_WORDS[r.reason]);
			waitUntil(notifyChat(env, r.roomId, r.rev));
			return json({ ok: true }, { headers: noStore });
		}
		case 'unpreview':
			return change(await removePreview(env.DB, viewer, Number(b.id)));
		case 'transcript': {
			const r = await transcribeVoice(
				env.DB,
				env.MEDIA,
				env.AI as unknown as AiBinding | undefined,
				viewer,
				b.file
			);
			if (!r.ok)
				return bad(
					r.reason === 'limit'
						? 'Transcripts are resting for today. Try again tomorrow.'
						: r.reason === 'dm'
							? 'Direct messages have no transcripts.'
							: r.reason === 'failed'
								? 'The words could not be made out this time. Try again later.'
								: 'Transcripts are not available now.'
				);
			return json({ ok: true, text: r.text }, { headers: noStore });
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
		case 'unread': {
			// Mark unread from here: only this person's own read marker moves.
			const done = await markUnreadFrom(env.DB, viewer, access, Number(b.id));
			return done ? json({ ok: true }, { headers: noStore }) : bad(POST_WORDS.gone);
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
