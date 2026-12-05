// The AI helpers' one door (docs/REFERENCE.md "Team chat", "AI helpers"; server/chat-ai.ts). POST JSON
//   { op: 'ask', room, question }          @Hub: a sourced answer from the hub's own knowledge
//   { op: 'catchup', room }                what the person has not read in a room they can read
//   { op: 'guide', room, root? }           a leader: a thread as a draft guide (shown, not stored)
//   { op: 'guide-save', title, summary, body }  a leader: save the chosen draft as an UNPUBLISHED guide
//   { op: 'panic', room, message }         a Sunday crew room: the panic card a message matches
//   { op: 'brief', room }                  a leader: a draft brief for an event or shoot thread
// Each runs only because a person pressed it, answers only that person, and keeps nothing but a
// count (the one stored thing is the guide a leader saves). A 404 unless teamChat and chatAi are on, the
// ANTHROPIC_API_KEY secret is set and the person has chat.ai; every room is re-checked inside.
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { isRoomId } from '#lib/chat.js';
import { chatAiOn } from '#lib/hub-settings.js';
import { requireCan } from '#lib/server/guards.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { viewerOf } from '#lib/server/chat.js';
import {
	askHub,
	catchMeUp,
	draftBrief,
	draftGuide,
	findPanicCard,
	saveGuideDraft
} from '#lib/server/chat-ai.js';
import { refreshIndex } from '#lib/server/search/refresh.js';
import { viewerOf as searchViewerOf } from '#lib/server/search/request.js';
import { scopeFor } from '#lib/server/search/viewer.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const noStore = { 'cache-control': 'private, no-store' };
const nf = () => error(404, 'Not found');

export const POST: RequestHandler = async ({ locals, url, request }) => {
	if (!locals.role) nf();
	requireCan(locals, 'chat.ai', url);
	const settings = await getHubSettings(env.DB);
	if (!chatAiOn(settings) || !env.ANTHROPIC_API_KEY) nf();
	const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!b || typeof b.op !== 'string') error(400, 'Bad request');
	const v = viewerOf(locals);
	const deps = { key: env.ANTHROPIC_API_KEY };
	const room = String(b.room ?? '');
	const reply = (r: { ok: boolean }) => json(r, { headers: noStore, status: 200 });

	if (b.op === 'guide-save') {
		const text = (k: string, max: number) =>
			typeof b[k] === 'string' ? (b[k] as string).slice(0, max) : '';
		const r = await saveGuideDraft(env.DB, deps, v, locals.rota ?? v.key, {
			title: text('title', 120),
			summary: text('summary', 300),
			body: text('body', 200_000)
		});
		return reply(r);
	}
	if (!isRoomId(room)) nf();
	switch (b.op) {
		case 'ask': {
			const sv = searchViewerOf(locals);
			await refreshIndex(env.DB, { today: sv.today });
			const scope = await scopeFor(env.DB, sv);
			return reply(await askHub(env.DB, deps, v, scope, room, String(b.question ?? '')));
		}
		case 'catchup':
			return reply(await catchMeUp(env.DB, deps, v, room));
		case 'guide': {
			const root =
				Number.isSafeInteger(b.root) && (b.root as number) > 0 ? (b.root as number) : null;
			return reply(await draftGuide(env.DB, deps, v, room, root));
		}
		case 'panic': {
			const id = Number(b.message);
			if (!Number.isSafeInteger(id) || id <= 0) error(400, 'Bad request');
			return reply(await findPanicCard(env.DB, deps, v, room, id));
		}
		case 'brief':
			return reply(await draftBrief(env.DB, deps, v, room));
		default:
			error(400, 'Bad request');
	}
};
