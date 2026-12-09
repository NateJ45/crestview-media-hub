// The chat rail's own choices (DESIGN.md "Context menus"): pin a room to the top of your own
// rail, hide a direct message until someone writes in it, and mark one room read or unread.
// Each is the person's own view only, checked by the room's door. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { groupRooms } from '#lib/chat-ui.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	accessForRoom,
	listRooms,
	markRoom,
	openDm,
	postMessage,
	roomPrefsFor,
	setRoomPlace,
	setRoomPref,
	type ChatViewer,
	type OkAccess
} from './chat';
import { saveHubSettings } from './hub-settings';

let db: ReturnType<typeof memoryD1>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam Lee', ['volunteer', 'av:member']);
const pat = v('Pat Kim', ['volunteer', 'av:member']);

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Pat');
}
function person(rota: string) {
	const email = `${rota.toLowerCase().replace(/\s+/g, '.')}@example.com`;
	db.raw
		.prepare(`INSERT INTO people (rota, sort, status, email) VALUES (?, 1, 'On rota', ?)`)
		.run(rota, email);
	db.raw
		.prepare(
			`INSERT INTO av_people (rota, full, status, email, guardian, changed_at, changed_by)
			 VALUES (?, ?, ?, ?, ?, '2026-11-01T00:00:00Z', 'test')`
		)
		.run(rota, rota, 'On rota', email, '');
}
const open = async (who: ChatViewer, room: string) => {
	const a = await accessForRoom(db, who, room);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	return a as OkAccess;
};
const say = async (who: ChatViewer, room: string, words: string) => {
	const r = await postMessage(db, who, await open(who, room), words);
	if (!r.ok) throw new Error('not posted');
};
const room = async (who: ChatViewer, id: string) =>
	(await listRooms(db, who))?.rooms.find((r) => r.id === id);
const dm = async (who: ChatViewer, id: string) =>
	(await listRooms(db, who))?.dms?.find((d) => d.id === id);

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true, chatDirect: true });
	for (const p of ['Sam Lee', 'Pat Kim']) person(p);
});

describe('pin to top', () => {
	it('is the person’s own, leads their rail and comes off again', async () => {
		expect(await setRoomPlace(db, sam, 'team:av', { pin: true })).toBe(true);
		expect((await room(sam, 'team:av'))?.pinned).toBe(true);
		expect((await room(pat, 'team:av'))?.pinned).toBeUndefined();
		const list = (await listRooms(db, sam))!;
		const groups = groupRooms(list.rooms as Parameters<typeof groupRooms>[0]).groups;
		expect(groups[0].key).toBe('pinned');
		expect(groups[0].rooms.map((r) => r.id)).toEqual(['team:av']);
		expect(groups.slice(1).some((g) => g.rooms.some((r) => r.id === 'team:av'))).toBe(false);
		expect(await setRoomPlace(db, sam, 'team:av', { pin: false })).toBe(true);
		expect((await room(sam, 'team:av'))?.pinned).toBeUndefined();
	});
	it('keeps the level and the mute beside it, and they keep the pin', async () => {
		await setRoomPref(db, sam, 'team:av', { level: 'nothing', mute: 'forever' });
		await setRoomPlace(db, sam, 'team:av', { pin: true });
		expect((await roomPrefsFor(db, sam))['team:av']).toEqual({
			level: 'nothing',
			muteUntil: 'forever'
		});
		await setRoomPref(db, sam, 'team:av', { level: 'all' });
		expect((await room(sam, 'team:av'))?.pinned).toBe(true);
	});
	it('refuses a room that does not open for the person, and an empty change', async () => {
		expect(await setRoomPlace(db, sam, 'leaders', { pin: true })).toBe(false);
		expect(await setRoomPlace(db, sam, 'team:av', {})).toBe(false);
		expect(await setRoomPlace(db, sam, 'team:av', { pin: 'yes' })).toBe(false);
		expect(await setRoomPlace(db, sam, 42, { pin: true })).toBe(false);
	});
});

describe('hide a conversation', () => {
	it('takes a direct message off the person’s own list until someone writes in it', async () => {
		const made = await openDm(db, sam, ['Pat Kim'], '');
		if (!made.ok) throw new Error('no dm');
		await say(pat, made.id, 'see you Sunday');
		expect(await setRoomPlace(db, sam, made.id, { hide: true })).toBe(true);
		expect((await dm(sam, made.id))?.hidden).toBe(true);
		// Nobody left: the other person's list is as it was, and Sam is still a member.
		expect((await dm(pat, made.id))?.hidden).toBeUndefined();
		expect((await accessForRoom(db, sam, made.id)).ok).toBe(true);
		await say(pat, made.id, 'are you still on sound?');
		expect((await dm(sam, made.id))?.hidden).toBeUndefined();
		expect((await dm(sam, made.id))?.unread).toBe(2);
	});
	it('can be shown again, and is only for direct messages', async () => {
		const made = await openDm(db, sam, ['Pat Kim'], '');
		if (!made.ok) throw new Error('no dm');
		await setRoomPlace(db, sam, made.id, { hide: true });
		expect(await setRoomPlace(db, sam, made.id, { hide: false })).toBe(true);
		expect((await dm(sam, made.id))?.hidden).toBeUndefined();
		expect(await setRoomPlace(db, sam, 'team:av', { hide: true })).toBe(false);
	});
	it('pins a conversation first in the list', async () => {
		const a = await openDm(db, sam, ['Pat Kim'], '');
		if (!a.ok) throw new Error('no dm');
		expect(await setRoomPlace(db, sam, a.id, { pin: true })).toBe(true);
		expect((await listRooms(db, sam))?.dms?.[0]).toMatchObject({ id: a.id, pinned: true });
	});
});

describe('mark read and unread', () => {
	it('reads a room up to its newest message', async () => {
		await say(pat, 'team:av', 'one');
		await say(pat, 'team:av', 'two');
		expect((await room(sam, 'team:av'))?.unread).toBe(2);
		expect(await markRoom(db, sam, 'team:av', true)).toBe(true);
		expect((await room(sam, 'team:av'))?.unread).toBe(0);
	});
	it('marks a read room unread: one to come back to, for that person only', async () => {
		await say(pat, 'team:av', 'one');
		await say(pat, 'team:av', 'two');
		await say(sam, 'team:av', 'my own, which never counts');
		await markRoom(db, sam, 'team:av', true);
		expect(await markRoom(db, sam, 'team:av', false)).toBe(true);
		expect((await room(sam, 'team:av'))?.unread).toBe(1);
		expect((await room(pat, 'team:av'))?.unread).toBe(1);
		// Asked twice, it is still one.
		expect(await markRoom(db, sam, 'team:av', false)).toBe(true);
		expect((await room(sam, 'team:av'))?.unread).toBe(1);
	});
	it('has nothing to mark in an empty room, or one where only the person wrote', async () => {
		expect(await markRoom(db, sam, 'team:av', true)).toBe(false);
		expect(await markRoom(db, sam, 'team:av', false)).toBe(false);
		await say(sam, 'team:av', 'hello');
		expect(await markRoom(db, sam, 'team:av', false)).toBe(false);
	});
	it('refuses a room that does not open for the person', async () => {
		expect(await markRoom(db, sam, 'leaders', true)).toBe(false);
		expect(await markRoom(db, sam, 'leaders', false)).toBe(false);
	});
});
