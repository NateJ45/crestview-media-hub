// Chat parity, package 3: what the room list says beside a room (mentions apart from unread, the
// person's own mute, a draft) and the typing indicator's door (who may say it, who may hear it).
// Each is the person's own view, checked by the room's door. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	accessForRoom,
	chatCounts,
	listRooms,
	markRoom,
	postMessage,
	saveDraft,
	setRoomPref,
	setTyping,
	typingKeys,
	type ChatViewer,
	type OkAccess
} from './chat';
import { saveHubSettings } from './hub-settings';

let db: ReturnType<typeof memoryD1>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam Lee', ['volunteer', 'av:member']);
const pat = v('Pat Kim', ['volunteer', 'av:member']);
const jo = v('Jo Ray', ['volunteer', 'creative:member']);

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
const room = async (who: ChatViewer, id: string, now = new Date()) =>
	(await listRooms(db, who, now))?.rooms.find((r) => r.id === id);

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true, chatDirect: true });
	for (const p of ['Sam Lee', 'Pat Kim', 'Jo Ray']) person(p);
});

describe('mentions apart from unread', () => {
	it('counts only the messages that name the person, as a part of the unread count', async () => {
		await say(pat, 'team:av', 'sound check is at nine');
		await say(pat, 'team:av', 'can you run the desk, @Sam?');
		const r = await room(sam, 'team:av');
		expect(r?.unread).toBe(2);
		expect(r?.mentions).toBe(1);
		// Pat's own view: nothing names Pat, so no mentions at all.
		expect((await room(pat, 'team:av'))?.mentions).toBeUndefined();
		expect(await chatCounts(db, sam)).toEqual({ unread: 2, mentions: 1 });
	});
	it('clears when the room is read', async () => {
		await say(pat, 'team:av', 'over to you @Sam');
		expect(await markRoom(db, sam, 'team:av', true)).toBe(true);
		const r = await room(sam, 'team:av');
		expect(r?.unread).toBe(0);
		expect(r?.mentions).toBeUndefined();
	});
	it('leaves a muted room out of the totals', async () => {
		await say(pat, 'team:av', 'ping @Sam');
		await setRoomPref(db, sam, 'team:av', { mute: 'forever' });
		expect(await chatCounts(db, sam)).toEqual({ unread: 0, mentions: 0 });
	});
});

describe('mute lengths and drafts on the list', () => {
	const now = new Date('2026-12-11T12:00:00.000Z');
	it('offers each length, and stops sending it once it has ended', async () => {
		for (const [choice, until] of [
			['15m', '2026-12-11T12:15:00.000Z'],
			['1h', '2026-12-11T13:00:00.000Z'],
			['8h', '2026-12-11T20:00:00.000Z'],
			['24h', '2026-12-12T12:00:00.000Z'],
			['forever', 'forever']
		] as const) {
			await setRoomPref(db, sam, 'team:av', { mute: choice }, now);
			expect((await room(sam, 'team:av', now))?.muteUntil).toBe(until);
		}
		await setRoomPref(db, sam, 'team:av', { mute: '15m' }, now);
		const later = new Date('2026-12-11T12:16:00.000Z');
		expect((await room(sam, 'team:av', later))?.muteUntil).toBeUndefined();
	});
	it('is the person’s own: another person sees no mute', async () => {
		await setRoomPref(db, sam, 'team:av', { mute: 'forever' }, now);
		expect((await room(pat, 'team:av', now))?.muteUntil).toBeUndefined();
	});
	it('marks a room with a draft for its owner only, and not once it is emptied', async () => {
		expect(await saveDraft(db, sam, 'team:av', 'half a thought')).toBe(true);
		expect((await room(sam, 'team:av'))?.draft).toBe(true);
		expect((await room(pat, 'team:av'))?.draft).toBeUndefined();
		await saveDraft(db, sam, 'team:av', '');
		expect((await room(sam, 'team:av'))?.draft).toBeUndefined();
	});
});

describe('the typing indicator', () => {
	const now = new Date('2026-12-11T12:00:00.000Z');
	const at = (s: number) => new Date(now.getTime() + s * 1000);

	it('shows people typing in a room, never the person who asks', async () => {
		expect(await setTyping(db, pat, 'team:av', true, now)).toBe(true);
		expect(await setTyping(db, sam, 'team:av', true, now)).toBe(true);
		expect(await typingKeys(db, sam, 'team:av', at(1))).toEqual(['Pat Kim']);
		expect(await typingKeys(db, pat, 'team:av', at(1))).toEqual(['Sam Lee']);
	});
	it('forgets a person after the hold time, and at once when they stop or send', async () => {
		await setTyping(db, pat, 'team:av', true, now);
		expect(await typingKeys(db, sam, 'team:av', at(9))).toEqual(['Pat Kim']);
		expect(await typingKeys(db, sam, 'team:av', at(11))).toEqual([]);
		await setTyping(db, pat, 'team:av', true, at(20));
		await setTyping(db, pat, 'team:av', false, at(21));
		expect(await typingKeys(db, sam, 'team:av', at(22))).toEqual([]);
	});
	it('refuses a room the person cannot open, and writes nothing', async () => {
		expect(await setTyping(db, sam, 'leaders', true, now)).toBe(false);
		expect(await setTyping(db, sam, 'no such room!', true, now)).toBe(false);
		expect(await setTyping(db, sam, 42, true, now)).toBe(false);
		const n = db.raw
			.prepare(`SELECT COUNT(*) AS n FROM chat_presence WHERE typing_room IS NOT NULL`)
			.get() as { n: number };
		expect(n.n).toBe(0);
	});
	it('stays out of a room the other person is not in', async () => {
		await setTyping(db, pat, 'team:av', true, now);
		// Jo is Creative only: the door that names who types sits behind accessForRoom, and Jo has
		// no such room, so the AV room has nothing to say to them.
		expect((await accessForRoom(db, jo, 'team:av')).ok).toBe(false);
	});
	it('keeps no time in the room list or anywhere a screen reads', async () => {
		await setTyping(db, pat, 'team:av', true, now);
		const list = JSON.stringify(await listRooms(db, sam, now));
		expect(list).not.toContain('typing');
	});
});
