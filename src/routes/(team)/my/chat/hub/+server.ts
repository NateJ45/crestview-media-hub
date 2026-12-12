// The JSON door for build C's room tools (docs/REFERENCE.md "Team chat", "Rooms that make
// themselves"):
//   GET   ?room=<id>  what the room's tool strip shows: the welcome and rules card (and whether
//         this person has read it), the room's bookmarks and rules, this person's own due
//         reminders and scheduled messages, and the meet-someone choice.
//   POST  {op, room, ...}: command (text: a slash command; the answer goes to the asker only
//         unless it is meant to post, like /poll), welcome (I've read this), tag (id, tag) and
//         answered (id, on) on #help-desk, bookmark (label, href) / unbookmark (id) / movebookmark
//         (id, dir), canvas (title, body, rev: the pinned page, chat.moderate) / uncanvas, rules (slow, leadersOnly, frozen), edit (id, body), history (id: the old
//         words, chat.oversee only), forward (id, to or rooms (up to 5), note), schedule (body, at) / unschedule
//         (id), reminderdone (id), handoff (crew rooms: the pack-down note), leavequiet, meet (on).
// The person is always `locals`. Every call re-derives access through `accessForRoom`; every
// refusal of the room itself is the same plain 404.
import { error, json } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { isRoomId } from '#lib/chat.js';
import { accessForRoom, notifyChat, viewerOf } from '#lib/server/chat.js';
import {
	addBookmark,
	archiveCanvas,
	cancelScheduled,
	doneReminder,
	remindOnMessage,
	editHistory,
	editMessage,
	forwardMessages,
	leaveQuietRooms,
	markWelcome,
	moveBookmark,
	postHandoff,
	removeBookmark,
	runCommand,
	saveCanvas,
	scheduleMessage,
	setAnswered,
	setForumTag,
	setMeet,
	setRules
} from '#lib/server/chat-hub.js';
import { hubStripData } from '#lib/server/chat-hub-strip.js';
import { requireCan } from '#lib/server/guards.js';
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
	return json(await hubStripData(env.DB, viewer, access), { headers: noStore });
};

export const POST: RequestHandler = async ({ locals, request, url }) => {
	if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
		error(415, 'JSON only');
	const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const { viewer, access } = await gate(locals, b?.room, url);
	const bad = (message: string, status = 400) => json({ message }, { status, headers: noStore });
	const ok = (extra: Record<string, unknown> = {}) =>
		json({ ok: true, ...extra }, { headers: noStore });
	const change = (
		r: { ok: true; roomId: string; rev: number } | { ok: false; message: string }
	) => {
		if (!r.ok) return bad(r.message);
		waitUntil(notifyChat(env, r.roomId, r.rev));
		return ok();
	};
	switch (b?.op) {
		case 'command': {
			const reply = await runCommand(env.DB, viewer, access, String(b.text ?? ''), {
				adminEmails: env.ADMIN_EMAILS
			});
			if (!reply) return bad('That is not a command the Hub knows. Try /help.');
			if (reply.posted) waitUntil(notifyChat(env, reply.posted.roomId, reply.posted.rev));
			return ok({
				reply: { words: reply.words, links: reply.links ?? [], rows: reply.rows ?? [] }
			});
		}
		case 'welcome':
			await markWelcome(env.DB, viewer, access);
			return ok();
		case 'canvas':
			return change(
				await saveCanvas(env.DB, viewer, access, { title: b.title, body: b.body, rev: b.rev })
			);
		case 'uncanvas':
			return change(await archiveCanvas(env.DB, viewer, access));
		case 'tag':
			return change(await setForumTag(env.DB, viewer, access, Number(b.id), b.tag));
		case 'answered':
			return change(await setAnswered(env.DB, viewer, access, Number(b.id), b.on === true));
		case 'bookmark':
			return change(await addBookmark(env.DB, viewer, access, b.label, b.href));
		case 'unbookmark':
			return change(await removeBookmark(env.DB, viewer, access, b.id));
		case 'movebookmark':
			return change(await moveBookmark(env.DB, viewer, access, b.id, b.dir === -1 ? -1 : 1));
		case 'rules':
			return change(
				await setRules(env.DB, viewer, access, {
					slow: b.slow,
					leadersOnly: b.leadersOnly,
					frozen: b.frozen
				})
			);
		case 'edit':
			return change(await editMessage(env.DB, viewer, access, Number(b.id), b.body));
		case 'history': {
			const list = await editHistory(env.DB, access, Number(b.id));
			if (!list) return bad('That is not available now.', 404);
			return ok({ history: list });
		}
		case 'forward': {
			// One room (`to`) or up to five (`rooms`), each a snapshot with its own live nudge.
			const r = await forwardMessages(
				env.DB,
				viewer,
				access,
				Number(b.id),
				Array.isArray(b.rooms) ? b.rooms : b.to,
				b.note,
				env.ADMIN_EMAILS
			);
			if (!r.ok) return bad(r.message);
			for (const x of r.sent) waitUntil(notifyChat(env, x.roomId, x.rev));
			return ok({ sent: r.sent.length, refused: r.refused });
		}
		case 'schedule': {
			const r = await scheduleMessage(env.DB, viewer, access, b.body, b.at);
			return r.ok ? ok({ id: r.id }) : bad(r.message);
		}
		case 'unschedule':
			return (await cancelScheduled(env.DB, viewer, b.id))
				? ok()
				: bad('That has already gone or been cancelled.');
		case 'remindmsg': {
			const r = await remindOnMessage(env.DB, viewer, access, b.id, b.when);
			return r.ok ? ok({ at: r.at }) : bad(r.message);
		}
		case 'reminderdone':
			await doneReminder(env.DB, viewer, b.id);
			return ok();
		case 'handoff': {
			const r = await postHandoff(
				env.DB,
				viewer,
				access,
				(b.note ?? {}) as Record<string, unknown>,
				env.ADMIN_EMAILS
			);
			if (!r.ok) return bad(r.message);
			waitUntil(notifyChat(env, r.roomId, r.rev));
			return ok({ broken: !!r.broken });
		}
		case 'leavequiet':
			return ok({ left: await leaveQuietRooms(env.DB, viewer) });
		case 'meet':
			return (await setMeet(env.DB, viewer, b.on === true))
				? ok()
				: bad('Meet someone is for adults on the rota.');
		default:
			return bad('That is not something this door does.');
	}
};
