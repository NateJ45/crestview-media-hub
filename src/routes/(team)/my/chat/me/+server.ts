// The person's own chat things (build A1, docs/REFERENCE.md "Team chat"):
//   GET   recent pictures for the + sheet: their own chat uploads (rooms they can still open) and
//         library pictures that are public-ready (`isPublicReady`). Nothing anyone else posted.
//   POST  {op, ...}: prefs (their own chat choices), room (room, level and/or mute), draft (room,
//         body: kept for another device, emptied on send), fav (ref, on: a starred GIF).
//   Build B: GET ?toasts=<after id> (what landed since, for the toast: first name and first words,
//         only for rooms they can open and through their level and mute), ?saved=1 (their saved
//         messages); POST status (their own words, never dates), save / unsave (message id),
//         mute (pid, on: a person for themselves only), readall, announce (id: a leader of that room).
// The person is always `locals` (`viewerOf`); every room is checked again by `accessForRoom`.
// Nothing here is emailed, pushed or sent to the Sheet. Every refusal is a plain 400 or 404.
import { error, json } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import {
	chatAvailable,
	mayPostPictures,
	myRecentPictures,
	notifyChat,
	saveChatPrefs,
	saveDraft,
	setGifFav,
	setRoomPref,
	setRoomPlace,
	markMentionsRead,
	markRoom,
	viewerOf
} from '#lib/server/chat.js';
import { chatPeople, resolvePid } from '#lib/server/chat-people.js';
import {
	announceMessage,
	chatToastsAfter,
	listSaved,
	markAllRead,
	saveMessage,
	setDnd,
	setPause,
	setPersonMuted,
	setStatus,
	unsaveMessage
} from '#lib/server/chat-notify.js';
import { requireCan } from '#lib/server/guards.js';
import { listMedia, mediaUrl } from '#lib/server/media.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const noStore = { 'cache-control': 'private, no-store' };

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.role) error(404, 'Not found');
	requireCan(locals, 'chat.read', url);
	const viewer = viewerOf(locals);
	if (!(await chatAvailable(env.DB, viewer))) error(404, 'Not found');
	if (url.searchParams.has('toasts')) {
		const after = Number(url.searchParams.get('toasts'));
		return json(await chatToastsAfter(env.DB, viewer, Number.isSafeInteger(after) ? after : 0), {
			headers: noStore
		});
	}
	if (url.searchParams.get('saved') === '1')
		return json({ saved: await listSaved(env.DB, viewer) }, { headers: noStore });
	if (!(await mayPostPictures(env.DB, viewer)))
		return json({ mine: [], library: [] }, { headers: noStore });
	const [mine, ready] = await Promise.all([
		myRecentPictures(env.DB, viewer),
		listMedia(env.DB, { filter: 'ready', kind: 'image' }).catch(() => [])
	]);
	const library = ready
		.filter((m) => m.sizes.length)
		.slice(0, 12)
		.map((m) => ({
			id: m.id,
			url: mediaUrl(m.id, m.sizes[0]),
			width: m.width,
			height: m.height,
			alt: m.alt
		}));
	return json({ mine, library }, { headers: noStore });
};

export const POST: RequestHandler = async ({ locals, request, url }) => {
	if (!locals.role) error(404, 'Not found');
	requireCan(locals, 'chat.read', url);
	if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
		error(415, 'JSON only');
	const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const viewer = viewerOf(locals);
	const answer = (ok: boolean, extra: Record<string, unknown> = {}) =>
		ok
			? json({ ok: true, ...extra }, { headers: noStore })
			: json(
					{ message: 'That did not save. Try again in a moment.' },
					{ status: 400, headers: noStore }
				);
	switch (b?.op) {
		case 'prefs': {
			const p = b.prefs && typeof b.prefs === 'object' ? (b.prefs as Record<string, unknown>) : {};
			const saved = await saveChatPrefs(env.DB, viewer, p);
			return answer(!!saved, { prefs: saved });
		}
		case 'room':
			return answer(
				await setRoomPref(env.DB, viewer, b.room, {
					...(b.level !== undefined ? { level: b.level } : {}),
					...(b.mute !== undefined ? { mute: b.mute } : {})
				})
			);
		// The rail's own choices (DESIGN.md "Context menus"): pin to the top, hide a direct message
		// until it speaks, and mark one room read or unread. The person's own view only.
		case 'place':
			return answer(
				await setRoomPlace(env.DB, viewer, b.room, {
					...(b.pin !== undefined ? { pin: b.pin } : {}),
					...(b.hide !== undefined ? { hide: b.hide } : {})
				})
			);
		case 'mark':
			return answer(await markRoom(env.DB, viewer, b.room, b.read !== false));
		case 'draft':
			requireCan(locals, 'chat.post', url);
			return answer(await saveDraft(env.DB, viewer, b.room, b.body));
		case 'fav':
			return answer(await setGifFav(env.DB, viewer, b.ref, b.on !== false));
		case 'status': {
			const r = await setStatus(env.DB, viewer, b.status, new Date(), {
				emoji: b.emoji,
				clear: b.clear
			});
			return r.ok
				? json({ ok: true, status: r.status }, { headers: noStore })
				: json({ message: r.message }, { status: 400, headers: noStore });
		}
		// Pause notifications for a while, or Do not disturb: the person's own, held in D1.
		case 'pause': {
			const until = await setPause(env.DB, viewer, b.for);
			return until === undefined
				? json({ message: 'That is not a length I offer.' }, { status: 400, headers: noStore })
				: json({ ok: true, pausedUntil: until }, { headers: noStore });
		}
		case 'mentionread':
			return answer(await markMentionsRead(env.DB, viewer, b.id === 'all' ? 'all' : Number(b.id)));
		case 'dnd':
			return answer(await setDnd(env.DB, viewer, b.on === true));
		case 'save':
		case 'unsave': {
			const id = Number(b.id);
			if (b.op === 'unsave') return answer(await unsaveMessage(env.DB, viewer, id));
			const r = await saveMessage(env.DB, viewer, id);
			return r.ok
				? json({ ok: true }, { headers: noStore })
				: json({ message: r.message }, { status: 400, headers: noStore });
		}
		case 'mute': {
			// An opaque id, resolved among the people chat may draw: never a name from the page.
			const people = await chatPeople(env.DB, viewer, env.BETTER_AUTH_SECRET ?? '').catch(
				() => new Map()
			);
			return answer(
				await setPersonMuted(env.DB, viewer, resolvePid(people, b.pid), b.on !== false)
			);
		}
		case 'readall':
			return answer(true, { rooms: await markAllRead(env.DB, viewer) });
		case 'announce': {
			const r = await announceMessage(env.DB, viewer, Number(b.id), {
				adminEmails: env.ADMIN_EMAILS
			});
			if (!r.ok) return json({ message: r.message }, { status: 400, headers: noStore });
			waitUntil(notifyChat(env, r.roomId, r.rev));
			return json({ ok: true, copied: r.copied }, { headers: noStore });
		}
		default:
			error(400, 'Unknown');
	}
};
