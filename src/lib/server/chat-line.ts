// The newest chat line this person may read, for the Team page's Chat row ("Pat: Christmas Eve,
// arrive by 4:00"). Everything goes through the chat module's own doors: `listRooms` (the rooms and
// direct messages the person may open), `accessForRoom` and `readMessages` (what they may read in
// one), so a room, a hidden message or a taken-down one is never shown here that Chat would not
// show. Read only: nothing is marked read. Never throws; null when chat is closed to them or quiet.
import { accessForRoom, listRooms, readMessages, type ChatViewer } from '#lib/server/chat.js';
import { snippetOf } from '#lib/chat.js';

export async function latestChatLine(db: D1Database, v: ChatViewer): Promise<string | null> {
	try {
		const list = await listRooms(db, v);
		if (!list) return null;
		const candidates = [
			...list.rooms
				.filter((r) => !r.overseen && r.lastAt)
				.map((r) => ({ id: r.id, at: r.lastAt ?? '', dm: null as string | null })),
			...(list.dms ?? [])
				.filter((d) => !d.hidden && d.lastAt && d.preview)
				.map((d) => ({ id: d.id, at: d.lastAt ?? '', dm: d.preview }))
		].sort((a, b) => b.at.localeCompare(a.at));
		const top = candidates[0];
		if (!top) return null;
		if (top.dm) return top.dm;
		const access = await accessForRoom(db, v, top.id);
		if (!access.ok) return null;
		const thread = await readMessages(db, v, access);
		const last = [...thread.messages].reverse().find((m) => m.state === 'shown' && m.body.trim());
		if (!last) return null;
		const words = snippetOf(last.body, 80);
		return words ? `${last.mine ? 'You' : last.who}: ${words}` : null;
	} catch {
		return null;
	}
}
