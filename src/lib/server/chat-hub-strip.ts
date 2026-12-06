// What a room's tool strip shows (docs/REFERENCE.md "Team chat", "Rooms that make themselves"):
// the welcome and rules card (and whether this person has read it), the room's bookmarks and
// rules, this person's own due reminders and scheduled messages, the meet-someone choice and
// the pinned canvas. Built from a room access the caller has already derived through
// `accessForRoom`; it reads only through server/chat-hub.ts and writes nothing.
//
// Two doors hand it out: GET /my/chat/hub?room= (the strip asking again after an action) and the
// room's own answer (/my/chat/api?room=&info=1, server/chat-room-page.ts), so the strip arrives
// with the messages and never pushes them down a moment later.
import { hubDef } from '#lib/chat-hub.js';
import type { ChatViewer, OkAccess } from '#lib/server/chat.js';
import {
	dueReminders,
	getCanvas,
	listBookmarks,
	meetChoice,
	myScheduled,
	welcomeSeen
} from '#lib/server/chat-hub.js';

export async function hubStripData(db: D1Database, viewer: ChatViewer, access: OkAccess) {
	const made = access.made ?? null;
	const def = access.kind === 'hub' ? hubDef(access.roomId) : null;
	const [seen, bookmarks, reminders, scheduled, meet, canvas] = await Promise.all([
		made && made.rules.length ? welcomeSeen(db, viewer, access.roomId) : Promise.resolve(true),
		listBookmarks(db, access.roomId),
		dueReminders(db, viewer, access.roomId),
		access.oversee ? myScheduled(db, viewer, access.roomId) : Promise.resolve([]),
		meetChoice(db, viewer),
		getCanvas(db, access.roomId)
	]);
	return {
		room: access.roomId,
		welcome: made && made.rules.length && !seen ? { rules: made.rules } : null,
		forum: !!made?.forum,
		postsBy: def?.post ?? 'all',
		bookmarks,
		rules: access.rules ?? { slow: 0, leadersOnly: false, frozen: false },
		reminders,
		scheduled,
		meet,
		// The room's pinned canvas (read through this same door) and who may write it.
		canvas,
		canvasEdit: access.moderate && !['dm', 'ask', 'first'].includes(access.kind),
		pin: access.pin,
		oversee: access.oversee,
		crew: !!access.crew && access.mayPost
	};
}
