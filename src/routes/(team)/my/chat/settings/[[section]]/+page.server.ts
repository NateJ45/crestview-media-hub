// Chat settings (build A1, docs/REFERENCE.md "Team chat", DESIGN.md "Chat settings"): one full-screen page,
// opened from the cog in the rail's user panel. The person's own choices (Privacy and DMs,
// Notifications, Appearance, Accessibility) save through /my/chat/me as they change; the leaders'
// parts (Overview, Rooms, Emoji, GIF shelf, Moderation, Voice cap) are the shared actions in
// server/chat-manage.ts, each re-checked there. The chat layout above has already checked the
// switch, `chat.read` and the under-18 rule; a leaders' section anyone else asks for is a 404.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { sectionOf } from '#lib/chat-prefs.js';
import { chatVoiceOn } from '#lib/hub-settings.js';
import { chatStorage, moderationSummary, roomPrefsFor, viewerOf } from '#lib/server/chat.js';
import { manageActions, manageData, mayManageChat } from '#lib/server/chat-manage.js';
import { monthUsage } from '#lib/server/chat-voice.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const key = params.section;
	const section = key ? sectionOf(key) : undefined;
	if (key && !section) error(404, 'Not found');
	const viewer = viewerOf(locals);
	const manage = mayManageChat(locals);
	const moderate = can(locals.roles, 'chat.moderate');
	// Which leaders' sections this person sees: Rooms and Overview for anyone who manages rooms,
	// the shelf, Moderation and Voice cap for leaders (`chat.moderate`).
	const leaders = {
		overview: manage,
		rooms: manage,
		emoji: moderate,
		gifs: moderate,
		moderation: moderate,
		voicecap: moderate
	} as Record<string, boolean>;
	if (section?.group === 'leaders' && !leaders[section.key]) error(404, 'Not found');

	const want = section?.key ?? '';
	const [roomPrefs, managed, moderation, voiceCap] = await Promise.all([
		want === 'notifications' ? roomPrefsFor(env.DB, viewer) : null,
		['overview', 'rooms', 'emoji', 'gifs'].includes(want) ? manageData(locals) : null,
		want === 'moderation'
			? Promise.all([moderationSummary(env.DB, viewer), chatStorage(env.DB)]).then(
					([m, storage]) => (m ? { ...m, storage } : null)
				)
			: null,
		want === 'voicecap'
			? getHubSettings(env.DB).then(async (s) => ({
					on: chatVoiceOn(s),
					cap: s.voiceMinutesCap,
					...(await monthUsage(env.DB))
				}))
			: null
	]);
	return {
		section: want,
		leaders,
		oversee: can(locals.roles, 'chat.oversee'),
		roomPrefs,
		managed,
		moderation,
		voiceCap
	};
};

export const actions: Actions = manageActions;
