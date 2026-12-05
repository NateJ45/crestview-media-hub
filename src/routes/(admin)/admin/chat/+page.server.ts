// Chat oversight (team chat step 4, docs/REFERENCE.md "Team chat", DESIGN.md "Chat"): every room a leader
// may open, with counts (never per person), open reports and a neutral under-18 flag, plus the
// record of taken-down and hidden messages. `chat.oversee` on the load; the one write is Show
// again (`chat.moderate`, `setHidden`). A 404 while team chat is off, like every chat door.
import { env, waitUntil } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { notifyChat, oversight, setHidden, viewerOf } from '#lib/server/chat.js';
import { monthUsage, voiceKeysSet } from '#lib/server/chat-voice.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { chatVoiceOn } from '#lib/hub-settings.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'chat.oversee', url);
	const view = await oversight(env.DB, viewerOf(locals));
	if (!view) error(404, 'Not found');
	// Voice (docs/REFERENCE.md "Team chat", "Voice"): the month's participant-minutes against the cap, counts
	// only, shown while the switch is on.
	const s = await getHubSettings(env.DB);
	const voice = chatVoiceOn(s)
		? { ...(await monthUsage(env.DB)), cap: s.voiceMinutesCap, keys: voiceKeysSet(env) }
		: null;
	return { ...view, voice };
};

export const actions: Actions = {
	// Layout loads do not guard form actions, so the action checks both capabilities itself.
	unhide: async ({ request, locals, url }) => {
		requireCan(locals, 'chat.oversee', url);
		requireCan(locals, 'chat.moderate', url);
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0)
			return fail(400, { problem: 'That message was not found.' });
		const r = await setHidden(env.DB, viewerOf(locals), id, false);
		if (!r.ok) return fail(409, { problem: 'That message is already showing, or has gone.' });
		waitUntil(notifyChat(env, r.roomId, r.rev));
		return { message: 'Showing again. The room sees it as before.' };
	}
};
