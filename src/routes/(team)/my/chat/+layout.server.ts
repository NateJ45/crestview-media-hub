// The Chat place (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"): the room list for the sidebar, the team
// emoji and GIF shelf, and the person's recent emoji. 404 while teamChat is off, for a young person
// while chatMinors is off, and for anyone chat is not open to (`listRooms` says null).
//
// Direct messages (chatDirect) come with the list: each one's other people as opaque ids, first
// names and faces from the team directory (chat-people.ts), never Roster names. `dms` is null when
// this person has no direct messages at all (the switch off, or someone under 18).
//
// Voice (docs/REFERENCE.md "Team chat", "Voice"): only while chatVoice is on, the Realtime secrets are set and
// this person has chat.voice; `voice.rooms` are the listed rooms with a call (team rooms, Leaders,
// open Sunday crews). /my/chat/voice re-checks each room on every call.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { ROOM_TEAMS } from '#lib/chat.js';
import { chatAiOn, gifSearchOn } from '#lib/hub-settings.js';
import { requireCan } from '#lib/server/guards.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import {
	chatPrefsOf,
	frequentEmoji,
	gifFavs,
	isInvisible,
	listRooms,
	listShelf,
	recentEmoji,
	threadsUnreadCount,
	viewerOf
} from '#lib/server/chat.js';
import { newsHref } from '#lib/main-nav.js';
import { unreadNews } from '#lib/server/announcements.js';
import { todayIso } from '#lib/server/db.js';
import { personKey } from '#lib/server/person-key.js';
import { chatPeople } from '#lib/server/chat-people.js';
import { mutedKeys, myStatus, quietOf, savedIds } from '#lib/server/chat-notify.js';
import { RESTING_WORDS, isVoiceKind, voiceStatus } from '#lib/server/chat-voice.js';
import type { LayoutServerLoad } from './$types';

function areaCounts(list: { teams: readonly string[]; leader: boolean }[]) {
	const out: Record<string, number> = { everyone: list.length };
	for (const t of ROOM_TEAMS) out[t] = list.filter((p) => p.teams.includes(t)).length;
	out.leaders = list.filter((p) => p.leader).length;
	return out;
}

export const load: LayoutServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'chat.read', url);
	depends('chat:rooms');
	const viewer = viewerOf(locals);
	// Team news is a row of Chat (DESIGN.md "Main places"): the page this person reads, and how many
	// posts they have not opened.
	const news = newsHref(locals.roles);
	// Only the threads count needs the rooms; the rest starts beside the list (docs/PERFORMANCE.md
	// "Full pass, 2026-12-19"). Each is the viewer's own, and the list still decides: no list, 404.
	const listP = listRooms(env.DB, viewer);
	const restP = Promise.all([
		listShelf(env.DB),
		recentEmoji(env.DB, viewer),
		getHubSettings(env.DB),
		chatPeople(env.DB, viewer, env.BETTER_AUTH_SECRET ?? '').catch(() => new Map()),
		isInvisible(env.DB, viewer),
		voiceStatus(env.DB, env, viewer),
		chatPrefsOf(env.DB, viewer.key),
		gifFavs(env.DB, viewer),
		frequentEmoji(env.DB, viewer),
		mutedKeys(env.DB, viewer).catch(() => new Set<string>()),
		savedIds(env.DB, viewer).catch(() => [] as number[]),
		myStatus(env.DB, viewer.key),
		quietOf(env.DB, viewer.key),
		listP.then((l) =>
			l
				? threadsUnreadCount(env.DB, viewer, [
						...l.rooms.map((r) => r.id),
						...(l.dms ?? []).map((d) => d.id)
					])
				: 0
		),
		news ? unreadNews(env.DB, personKey(locals), locals.roles, todayIso()).catch(() => 0) : 0
	]);
	restP.catch(() => {});
	const list = await listP;
	if (!list) error(404, 'Not found');
	const [
		shelf,
		recent,
		settings,
		people,
		invisible,
		vs,
		prefs,
		favs,
		frequent,
		mutes,
		saved,
		statusEdit,
		quiet,
		threadsUnread,
		newsUnread
	] = await restP;
	// GIF search shows only with the switch on AND the Giphy key set (the endpoint checks both too).
	const gifSearch = !!env.GIPHY_API_KEY && gifSearchOn(settings);
	// The AI helpers (server/chat-ai.ts) show their buttons only with the switch on, the key set and
	// the capability; the door re-checks everything, and a young person's request is refused there.
	const chatAi =
		!!env.ANTHROPIC_API_KEY && chatAiOn(settings) && can(locals.roles, 'chat.ai')
			? { draft: can(locals.roles, 'chat.ai.draft') }
			: null;
	const voice = vs.on
		? {
				rooms: list.rooms
					.filter((r) => isVoiceKind(r.kind) && (!r.sunday || r.sunday.phase === 'open'))
					.map((r) => r.id),
				resting: vs.resting ? RESTING_WORDS : null
			}
		: null;
	const { dms, ...rest } = list;
	return {
		chatRooms: {
			...rest,
			threadsUnread,
			news: news ? { href: news, unread: newsUnread } : null,
			dms:
				dms?.map((d) => ({
					id: d.id,
					label: d.label,
					group: d.group,
					unread: d.unread,
					lastAt: d.lastAt,
					preview: d.preview,
					...(d.pinned ? { pinned: true } : {}),
					...(d.hidden ? { hidden: true } : {}),
					...(d.muteUntil ? { muteUntil: d.muteUntil } : {}),
					...(d.draft ? { draft: true } : {}),
					people: d.others.flatMap((k) => {
						const p = people.get(k);
						return p
							? [{ pid: p.pid, name: p.name, first: p.first, face: p.face, status: p.status }]
							: [];
					})
				})) ?? null
		},
		// Everyone chat may draw, by opaque id: first name and last initial, chip, and (for a viewer
		// with team.directory) the directory face and card. Never a Roster name, never presence.
		chatPeople: Object.fromEntries(
			[...people.values()].map((p) => [
				p.pid,
				{
					name: p.name,
					first: p.first,
					chip: p.chip,
					chips: p.chips,
					tone: p.tone,
					status: p.status,
					face: p.face,
					card: p.card
				}
			])
		),
		chatDirectory: can(locals.roles, 'team.directory'),
		chatMe: {
			pid: people.get(viewer.key)?.pid || '',
			chip: people.get(viewer.key)?.chip || '',
			invisible,
			// Package 4: their own status editor values, a running pause and Do not disturb.
			statusEdit,
			quiet,
			// Build B: their own status words, and the people they muted for themselves (opaque ids).
			status: people.get(viewer.key)?.status ?? '',
			// Build A1: the person's own chat choices (D1, chat_prefs), never localStorage.
			prefs
		},
		// Build B: messages the person saved (ids), and people they muted for themselves (opaque ids).
		savedIds: saved,
		mutedPids: [...mutes].flatMap((k) => (people.get(k)?.pid ? [people.get(k)!.pid] : [])),
		gifFavs: favs,
		frequentEmoji: frequent,
		// How many people each area of the phone's places strip has (counts only, never who): each
		// team, the leaders, and everyone chat may draw.
		chatAreas: areaCounts([...people.values()]),
		shelf,
		recentEmoji: recent,
		gifSearch,
		chatAi,
		voice
	};
};
