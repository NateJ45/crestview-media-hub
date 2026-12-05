// The live back-channel's door (team chat step 5, docs/REFERENCE.md "Team chat"): during a live run the cue
// screen asks which crew room, if any, this person may open for the service being called. Only
// an OPEN crew room this person may open now (`crewLinksFor`, the same door as This Sunday's
// link); otherwise a plain 404, so nothing is drawn. Room words only: no names, no messages
// (those come from /my/chat/api like any room).
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { roomLabel, seenByWords } from '#lib/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { accessForRoom, crewLinksFor, mayPostPictures, viewerOf } from '#lib/server/chat.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.role) error(404, 'Not found');
	requireCan(locals, 'chat.read', url);
	const service = (url.searchParams.get('service') ?? '').trim().toLowerCase();
	if (!service) error(404, 'Not found');
	const viewer = viewerOf(locals);
	const link = (await crewLinksFor(env.DB, viewer)).find(
		(l) => l.phase === 'open' && l.service.trim().toLowerCase() === service
	);
	if (!link) error(404, 'Not found');
	const a = await accessForRoom(env.DB, viewer, link.id);
	if (!a.ok) error(404, 'Not found');
	return json(
		{
			room: {
				id: a.roomId,
				label: roomLabel(a),
				seenBy: seenByWords(a),
				prompts: [],
				mayPost: a.mayPost,
				pin: false,
				pictures: a.mayPost && (await mayPostPictures(env.DB, viewer)),
				moveToLibrary: a.moderate && can(locals.roles, 'media.upload')
			},
			service: link.service
		},
		{ headers: { 'cache-control': 'private, no-store' } }
	);
};
