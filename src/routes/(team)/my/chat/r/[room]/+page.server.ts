// One room (README "Team chat"). Access is `accessForRoom` again here (the layout's list is not
// trusted): the same plain 404 for a room that does not exist and one this person may not open.
// Messages themselves come from the JSON door (/my/chat/api) so the socket nudge can refresh them.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { roomLabel, seenByWords, welcomePrompts } from '#lib/chat.js';
import { accessForRoom, viewerOf } from '#lib/server/chat.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const a = await accessForRoom(env.DB, viewerOf(locals), params.room);
	if (!a.ok || a.kind === 'thread') error(404, 'Not found');
	return {
		room: {
			id: a.roomId,
			kind: a.kind,
			team: a.team,
			label: roomLabel(a),
			seenBy: seenByWords(a),
			prompts: welcomePrompts(a),
			mayPost: a.mayPost,
			pin: a.pin,
			moderate: a.moderate,
			react: a.react
		}
	};
};
