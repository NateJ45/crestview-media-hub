// What a room's page shows besides its messages (docs/REFERENCE.md "Team chat", "Instant room
// switching"): the room's name, what this person may do there, their draft and notification
// level, and for a Sunday crew room its ticket and cover lines. Built from a room access the
// caller has already derived through `accessForRoom`; nothing is written here.
//
// It travels with the messages from the JSON door (/my/chat/api?room=...&info=1), so a room opens
// with one request and the browser can keep the last answer in the tab's memory
// (src/lib/chat-instant.ts). A thread that is not an event's room has no page: null.
//
// A Sunday crew room gets its ticket (service, date, time, room, phase) and its cover lines, both
// worked out from the rota mirror on this read. "I can do this" on a line is the existing D1
// offer (`offerSlot`, slot-offers.ts), through the page's own action.
import { can } from '#lib/capabilities.js';
import { mayManageRoom, roomLabel, seenByWords, welcomePrompts } from '#lib/chat.js';
import { crewTicket, sundayStatus } from '#lib/chat-crew.js';
import { serviceState } from '#lib/service-day.js';
import {
	chatPrefsOf,
	draftFor,
	mayPostPictures,
	roomPrefsFor,
	type ChatViewer,
	type OkAccess
} from '#lib/server/chat.js';
import { hubStripData } from '#lib/server/chat-hub-strip.js';
import { chatPeople } from '#lib/server/chat-people.js';
import { crewCoverLines } from '#lib/server/chat-crew.js';
import { todayIso } from '#lib/server/db.js';
import { boothNow } from '#lib/server/booth.js';
import { openJobsFor } from '#lib/server/slot-offers.js';

export async function roomPageData(
	db: D1Database,
	secret: string,
	locals: App.Locals,
	viewer: ChatViewer,
	a: OkAccess
) {
	// An event's room (build C) opens as a page too; other threads stay inside their subject's page.
	if (a.kind === 'thread' && !a.roomId.startsWith('thread:event:')) return null;
	const eventTitle = a.roomId.startsWith('thread:event:')
		? ((
				await db
					.prepare(`SELECT title FROM events WHERE id = ? AND draft = 0`)
					.bind(a.roomId.slice('thread:event:'.length))
					.first<{ title: string }>()
					.catch(() => null)
			)?.title ?? null)
		: null;
	let crewRoom = null;
	if (a.crew) {
		const f = a.crew;
		const live = f.phase === 'open';
		const [lines, open] = await Promise.all([
			crewCoverLines(db, f),
			// Offers only while the room is open, only for jobs the person could take anyway.
			live && locals.rota ? openJobsFor(db, locals.rota, todayIso()) : Promise.resolve([])
		]);
		// The Sunday status line: the phase and the service's own state, both from service-day.ts.
		const state = serviceState(
			new Date(),
			f.date,
			f.time ? [{ name: f.service, time: f.time }] : []
		);
		// The booth stream card: the OBS lamp only, read only, while the room is open and the person
		// sees the booth lamps (booth.status). Never red, nothing pulses; no lamps, no card.
		const stream =
			f.phase === 'open' && can(locals.roles, 'booth.status')
				? ((await boothNow(db).catch(() => null))?.lamps?.find((l) => l.key === 'obs') ?? null)
				: null;
		crewRoom = {
			status: sundayStatus(f.phase, state, f.service),
			stream,
			ticket: crewTicket(f.service, f.date, f.time, f.phase),
			lines: lines.map((l) => {
				const job = open.find((j) => j.serviceId === f.serviceId && j.slot === l.slot);
				const offer: 'can' | 'made' | 'none' | null =
					l.state !== 'open' || !live ? null : job ? (job.offer ? 'made' : 'can') : 'none';
				return {
					...l,
					offer,
					offerId: job?.offer?.id ?? null
				};
			}),
			// Leaders find cover from Today on /admin (the existing GapCover); never from here.
			findCover: live && can(locals.roles, 'rota.edit')
		};
	}
	// Independent reads, together (docs/PERFORMANCE.md): the page waits for the slowest, not the sum.
	const [pictures, draft, prefs, rooms, people, strip] = await Promise.all([
		a.mayPost ? mayPostPictures(db, viewer) : false,
		a.mayPost ? draftFor(db, viewer, a) : '',
		chatPrefsOf(db, viewer.key),
		roomPrefsFor(db, viewer),
		a.dm ? chatPeople(db, viewer, secret) : null,
		// The tool strip comes with the room, so it is drawn with the messages (chat-hub-strip.ts).
		hubStripData(db, viewer, a).catch(() => null)
	]);
	const own = rooms[a.roomId];
	return {
		room: {
			id: a.roomId,
			kind: a.kind,
			team: a.team,
			label: eventTitle ?? roomLabel(a),
			seenBy: seenByWords(a),
			// Build C: a room that makes itself (category, forum, rules card) and its room rules.
			made: a.made ?? null,
			rules: a.rules ?? null,
			prompts: welcomePrompts(a),
			mayPost: a.mayPost,
			pin: a.pin,
			moderate: a.moderate,
			react: a.react,
			// Step 5: may this person attach pictures (a young person without the team photo
			// consent gets no button, so nothing says who is under 18), and may they move one to
			// the media library (leaders who also upload to it).
			pictures,
			moveToLibrary: a.moderate && can(locals.roles, 'media.upload'),
			// Build A1: the words this person had started here, from any device (D1, chat_drafts).
			draft,
			// Build B: this person's own notification level and mute for the room (D1), and the default
			// that applies when they have not chosen one, for the bell in the header.
			notify: {
				level: own?.level ?? null,
				muteUntil: own?.muteUntil ?? null,
				defaultLevel: a.kind === 'dm' ? prefs.dmLevel : prefs.roomLevel
			},
			// "Ask the leaders": the asker's own thread, or (for leaders) whose ask it is.
			ask: a.ask ?? null,
			// The topic line (team, custom and Leaders rooms), and who may change it or the name.
			topic: a.topic ?? '',
			mayTopic:
				['team', 'custom', 'leaders'].includes(a.kind) && mayManageRoom(locals.roles, a.team),
			mayRename: a.kind === 'custom' && mayManageRoom(locals.roles, a.team),
			// A direct message: the other people as opaque ids and first names (never Roster names).
			dm:
				a.dm && people
					? {
							group: a.dm.group,
							named: a.dm.named,
							people: a.dm.others.flatMap((k) => {
								const p = people.get(k);
								return p ? [{ pid: p.pid, name: p.name, first: p.first, face: p.face }] : [];
							})
						}
					: null
		},
		crewRoom,
		strip
	};
}

export type RoomPageData = NonNullable<Awaited<ReturnType<typeof roomPageData>>>;
