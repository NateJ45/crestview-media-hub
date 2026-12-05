// The person's own chat things (build A1, docs/REFERENCE.md "Team chat"):
//   GET   recent pictures for the + sheet: their own chat uploads (rooms they can still open) and
//         library pictures that are public-ready (`isPublicReady`). Nothing anyone else posted.
//   POST  {op, ...}: prefs (their own chat choices), room (room, level and/or mute), draft (room,
//         body: kept for another device, emptied on send), fav (ref, on: a starred GIF).
// The person is always `locals` (`viewerOf`); every room is checked again by `accessForRoom`.
// Nothing here is emailed, pushed or sent to the Sheet. Every refusal is a plain 400 or 404.
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import {
	chatAvailable,
	mayPostPictures,
	myRecentPictures,
	saveChatPrefs,
	saveDraft,
	setGifFav,
	setRoomPref,
	viewerOf
} from '#lib/server/chat.js';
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
		case 'draft':
			requireCan(locals, 'chat.post', url);
			return answer(await saveDraft(env.DB, viewer, b.room, b.body));
		case 'fav':
			return answer(await setGifFav(env.DB, viewer, b.ref, b.on !== false));
		default:
			error(400, 'Unknown');
	}
};
