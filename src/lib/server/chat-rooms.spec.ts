// Team chat, step 2: team rooms, Leaders, custom rooms, threads, mentions, reactions, pins, recent
// emoji and the shelf (docs/CHAT-PLAN.md). Every room opens through accessForRoom; a minor, an
// outsider and a non-leader are refused; mentions only reach people who can read the room and
// their push words name nobody; uploads lose their location. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { isReaction, mentionNames, placeWords, tokensOf } from '#lib/chat.js';
import { messageFor } from '#lib/push-rules.js';
import type { NoticeItem } from '#lib/notices.js';
import { storeGroupMentions } from './chat-hub';
import { memoryD1 } from './d1-sqlite.testutil';
import { gpsJpeg } from './gps-jpeg.testutil';
import {
	accessForRoom,
	addEmoji,
	addGif,
	archiveRoom,
	createRoom,
	listRooms,
	listShelf,
	mentionsAndReplies,
	postMessage,
	react,
	readMessages,
	recentEmoji,
	setPinned,
	type ChatViewer,
	type OkAccess
} from './chat';
import { saveHubSettings } from './hub-settings';
import { markMinor } from './minors';
import { hasLocation, walkGif } from './strip-location';

let db: ReturnType<typeof memoryD1>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam Lee', ['volunteer', 'av:member']);
const pat = v('Pat Kim', ['volunteer', 'av:member']);
const casey = v('Casey Fox', ['volunteer', 'creative:member']);
const lead = v('Robin Ash', ['volunteer', 'creative:member', 'creative:lead']);
const jordan = v('Jordan Bell', ['volunteer', 'coordinator']);

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Pat');
}

const open = async (who: ChatViewer, room: string) => {
	const a = await accessForRoom(db, who, room);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	return a as OkAccess;
};

const post = async (who: ChatViewer, room: string, body: string, replyTo?: number) => {
	const r = await postMessage(db, who, await open(who, room), body, new Date(), {
		replyTo,
		adminEmails: ''
	});
	if (!r.ok) throw new Error(r.reason);
	return r;
};

function person(rota: string, email: string, status = 'On rota') {
	db.raw
		.prepare(`INSERT INTO people (rota, sort, status, email) VALUES (?, 1, ?, ?)`)
		.run(rota, status, email);
	db.raw
		.prepare(
			`INSERT INTO av_people (rota, full, status, email, guardian, changed_at, changed_by)
			 VALUES (?, ?, ?, ?, ?, '2026-11-01T00:00:00Z', 'test')`
		)
		.run(rota, rota, status, email, '');
}

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true });
});

describe('who may open a team room', () => {
	it('is refused for everyone while the switch is off', async () => {
		await settings({ teamChat: false });
		expect(await accessForRoom(db, sam, 'team:av')).toEqual({ ok: false, reason: 'off' });
		expect(await accessForRoom(db, jordan, 'leaders')).toEqual({ ok: false, reason: 'off' });
		expect(await listRooms(db, jordan)).toBeNull();
	});

	it('follows the team roles: AV in AV, never in Creative; leaders read every team room', async () => {
		expect((await accessForRoom(db, sam, 'team:av')).ok).toBe(true);
		expect(await accessForRoom(db, sam, 'team:creative')).toEqual({
			ok: false,
			reason: 'forbidden'
		});
		expect(await accessForRoom(db, casey, 'team:av')).toEqual({ ok: false, reason: 'forbidden' });
		expect((await accessForRoom(db, jordan, 'team:creative')).ok).toBe(true);
	});

	it('keeps the Leaders room to leaders, and never a young person even with chatMinors on', async () => {
		expect(await accessForRoom(db, sam, 'leaders')).toEqual({ ok: false, reason: 'forbidden' });
		expect((await accessForRoom(db, jordan, 'leaders')).ok).toBe(true);
		person('Jordan Bell', 'jordan@example.test');
		expect((await markMinor(db, 'Jordan Bell', '2028-03', 'Pat')).ok).toBe(true);
		expect(await accessForRoom(db, jordan, 'leaders')).toEqual({ ok: false, reason: 'minor' });
		await settings({ teamChat: true, chatMinors: true });
		expect(await accessForRoom(db, jordan, 'leaders')).toEqual({
			ok: false,
			reason: 'forbidden'
		});
	});

	it('keeps under-18s out of every room while chatMinors is off', async () => {
		person('Sam Lee', 'sam@example.test');
		expect((await markMinor(db, 'Sam Lee', '2028-03', 'Pat')).ok).toBe(true);
		expect(await accessForRoom(db, sam, 'team:av')).toEqual({ ok: false, reason: 'minor' });
		expect(await listRooms(db, sam)).toBeNull();
		await settings({ teamChat: true, chatMinors: true });
		expect((await accessForRoom(db, sam, 'team:av')).ok).toBe(true);
	});

	it('opens Youth social only while its setting is on', async () => {
		const youth = v('Alex Ray', ['volunteer', 'youth:member']);
		expect(await accessForRoom(db, youth, 'team:youth')).toEqual({
			ok: false,
			reason: 'forbidden'
		});
		await settings({ teamChat: true, youthAccount: true });
		expect((await accessForRoom(db, youth, 'team:youth')).ok).toBe(true);
	});

	it('is refused for someone with no chat capability (a guest)', async () => {
		const guest = v('guest:1', ['guest', 'editor']);
		expect(await accessForRoom(db, guest, 'team:worship')).toEqual({
			ok: false,
			reason: 'forbidden'
		});
	});
});

describe('custom rooms', () => {
	it('lets leaders make rooms anywhere (a Creative lead too, since 2026-12-12), never a volunteer', async () => {
		expect((await createRoom(db, lead, { team: 'av', title: 'Camera crew' })).ok).toBe(true);
		expect((await createRoom(db, lead, { team: 'everyone', title: 'All of us' })).ok).toBe(true);
		expect(await createRoom(db, sam, { team: 'av', title: 'Mine' })).toMatchObject({ ok: false });
		expect(await createRoom(db, casey, { team: 'creative', title: 'Mine' })).toMatchObject({
			ok: false
		});
		const r = await createRoom(db, lead, { team: 'creative', title: 'Edit night' });
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect((await accessForRoom(db, casey, r.id)).ok).toBe(true);
		expect(await accessForRoom(db, sam, r.id)).toEqual({ ok: false, reason: 'forbidden' });
		const all = await createRoom(db, jordan, { team: 'everyone', title: 'Everyone' });
		expect(all.ok).toBe(true);
		if (!all.ok) return;
		expect((await accessForRoom(db, sam, all.id)).ok).toBe(true);
		expect((await accessForRoom(db, casey, all.id)).ok).toBe(true);
	});

	it('archives a room: it leaves the list, its words stay, nobody posts more', async () => {
		const r = await createRoom(db, lead, { team: 'creative', title: 'Edit night' });
		if (!r.ok) throw new Error(r.message);
		await post(casey, r.id, 'Who is in?');
		expect(await archiveRoom(db, casey, r.id)).toBe(false);
		expect(await archiveRoom(db, lead, r.id)).toBe(true);
		expect((await listRooms(db, casey))?.rooms.some((x) => x.id === r.id)).toBe(false);
		const a = await open(casey, r.id);
		expect(a.mayPost).toBe(false);
		expect((await readMessages(db, casey, a)).messages).toHaveLength(1);
	});
});

describe('the room list', () => {
	it('lists only rooms the person can open, with neutral unread counts from other people', async () => {
		await post(pat, 'team:av', 'Spare HDMI is in the drawer');
		await post(sam, 'team:av', 'Thanks');
		const list = await listRooms(db, sam);
		expect(list?.rooms.map((r) => r.id)).toEqual(['team:av', 'room:allteams']);
		expect(list?.rooms[0]).toMatchObject({ label: 'AV team', unread: 1, overseen: false });
		const lead = await listRooms(db, jordan);
		expect(lead?.rooms.map((r) => r.id)).toEqual([
			'team:av',
			'team:creative',
			'team:worship',
			'leaders',
			'room:allteams'
		]);
		expect(lead?.rooms.find((r) => r.id === 'team:creative')?.overseen).toBe(true);
		expect(lead?.mayCreate).toContain('everyone');
	});
});

describe('threads in a room', () => {
	it('keeps replies out of the room and counts them under their message', async () => {
		const root = await post(sam, 'team:av', 'Sunday plan?');
		await post(pat, 'team:av', 'I can do sound', root.id);
		await post(sam, 'team:av', 'Great', root.id);
		const a = await open(sam, 'team:av');
		const room = await readMessages(db, sam, a);
		expect(room.messages.map((m) => m.body)).toEqual(['Sunday plan?']);
		expect(room.messages[0].replies).toBe(2);
		const thread = await readMessages(db, sam, a, 0, { root: root.id });
		expect(thread.messages.map((m) => m.body)).toEqual(['Sunday plan?', 'I can do sound', 'Great']);
		const reply = await postMessage(db, sam, a, 'nested', new Date(), {
			replyTo: thread.messages[1].id
		});
		expect(reply).toEqual({ ok: false, reason: 'gone' });
	});
});

describe('mentions', () => {
	beforeEach(() => {
		person('Sam Lee', 'sam@example.test');
		person('Pat Kim', 'pat@example.test');
		person('Casey Fox', 'casey@example.test', 'Off rota');
	});

	it('notes a mention only for someone who can read the room, never the writer', async () => {
		const r = await post(pat, 'team:av', 'Hey @Sam can you bring the HDMI? @Casey @Pat');
		expect(r.mentioned).toBe(1);
		const items = await mentionsAndReplies(db, sam, { mentionsOnly: true });
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({ who: 'Pat', place: 'in AV', roomLabel: 'AV team' });
		expect(await mentionsAndReplies(db, casey, { mentionsOnly: true })).toEqual([]);
	});

	it('lists replies to my messages, and drops a mention once I can no longer open the room', async () => {
		const root = await post(sam, 'team:av', 'Who has the key?');
		await post(pat, 'team:av', 'Me', root.id);
		expect((await mentionsAndReplies(db, sam)).map((i) => i.kind)).toEqual(['reply']);
		await settings({ teamChat: false });
		expect(await mentionsAndReplies(db, sam)).toEqual([]);
	});

	it('pushes fixed words that name nobody', () => {
		const item = {
			kind: 'chat-mention',
			key: `chat-mention:12:${placeWords({ kind: 'team', team: 'av' })}`,
			at: '2026-12-04T10:00:00Z',
			title: 'You were mentioned in AV',
			detail: 'Pat: Hey @Sam can you bring the HDMI?',
			href: '/my/chat/r/team:av#m12',
			unread: true,
			priority: 'answer'
		} as NoticeItem;
		const m = messageFor([item], 1);
		expect(m.title).toBe('You were mentioned in AV');
		expect(`${m.title} ${m.body}`).not.toMatch(/Pat|Sam|HDMI/);
		// A custom room's typed name never reaches a phone.
		expect(placeWords({ kind: 'custom', team: 'creative', title: "Sam's birthday" })).toBe(
			'in a Creative room'
		);
	});

	it('lets only a leader ping the whole room with @room; @leaders is open to all', async () => {
		person('Jordan Bell', 'jordan@example.test');
		const send = async (who: ChatViewer, words: string) => {
			const r = await post(who, 'team:av', words);
			return storeGroupMentions(db, who, await open(who, 'team:av'), r.id, words, '');
		};
		// A volunteer typing @room pings nobody: plain words.
		expect(await send(pat, 'Heads up @room')).toBe(0);
		expect(await mentionsAndReplies(db, sam, { mentionsOnly: true })).toEqual([]);
		// A leader's @room reaches the people who can open the room, never the writer, never an outsider.
		expect(await send(jordan, 'Everyone: @room')).toBeGreaterThan(0);
		const got = await mentionsAndReplies(db, sam, { mentionsOnly: true });
		expect(got).toHaveLength(1);
		expect(await mentionsAndReplies(db, casey, { mentionsOnly: true })).toEqual([]);
		expect(await mentionsAndReplies(db, jordan, { mentionsOnly: true })).toEqual([]);
	});

	it('reads @First names, at most five, once each', () => {
		expect(mentionNames('@sam and @Sam, email a@b.c, (@Pat) @a1')).toEqual(['sam', 'pat', 'a']);
		expect(mentionNames('@a @b @c @d @e @f @g')).toHaveLength(5);
	});
});

describe('reactions', () => {
	it('counts reactions with first names, toggles mine and refuses junk', async () => {
		const m = await post(sam, 'team:av', 'Great job Sunday');
		expect((await react(db, pat, m.id, '👍', true)).ok).toBe(true);
		expect((await react(db, sam, m.id, '👍', true)).ok).toBe(true);
		expect((await react(db, sam, m.id, '👍', true)).ok).toBe(false);
		expect((await react(db, sam, m.id, 'hello', true)).ok).toBe(false);
		expect((await react(db, sam, m.id, ':nope:', true)).ok).toBe(false);
		expect((await react(db, casey, m.id, '🎉', true)).ok).toBe(false);
		const view = await readMessages(db, sam, await open(sam, 'team:av'));
		expect(view.messages[0].reactions).toEqual([
			{ emoji: '👍', count: 2, mine: true, names: ['Pat', 'Sam'] }
		]);
		expect((await react(db, sam, m.id, '👍', false)).ok).toBe(true);
		const after = await readMessages(db, pat, await open(pat, 'team:av'));
		expect(after.messages[0].reactions).toEqual([
			{ emoji: '👍', count: 1, mine: true, names: ['Pat'] }
		]);
		expect(await recentEmoji(db, sam)).toEqual(['👍']);
	});

	it('knows a reaction from words', () => {
		expect(isReaction('❤️')).toBe(true);
		expect(isReaction('👍🏽')).toBe(true);
		expect(isReaction(':lamp:')).toBe(true);
		expect(isReaction('ok')).toBe(false);
		expect(isReaction('<b>')).toBe(false);
	});
});

describe('pins', () => {
	it('lets a leader pin in a team room, never a member, and never a reply', async () => {
		const m = await post(sam, 'team:av', 'Parking is round the back');
		expect((await setPinned(db, sam, m.id, true)).ok).toBe(false);
		expect((await setPinned(db, jordan, m.id, true)).ok).toBe(true);
		const reply = await post(pat, 'team:av', 'Thanks', m.id);
		expect((await setPinned(db, jordan, reply.id, true)).ok).toBe(false);
		const view = await readMessages(db, sam, await open(sam, 'team:av'));
		expect(view.messages[0].pinned).toBe(true);
	});
});

describe('message words', () => {
	it('cuts team emoji, mentions and GIFs out as tokens that keep what was typed', () => {
		expect(tokensOf('hi @Sam :lamp: [gif:g_abcdef12] ok')).toEqual([
			{ t: 'text', v: 'hi ' },
			{ t: 'mention', v: '@Sam' },
			{ t: 'text', v: ' ' },
			{ t: 'emoji', v: ':lamp:', code: 'lamp' },
			{ t: 'text', v: ' ' },
			{ t: 'gif', v: '[gif:g_abcdef12]', id: 'g_abcdef12' },
			{ t: 'text', v: ' ok' }
		]);
	});
});

/** A 1x1 two-frame GIF with an XMP block and a comment, the way an editor might save one. */
function xmpGif(): Uint8Array {
	const b: number[] = [];
	const push = (...xs: number[]) => b.push(...xs);
	const ascii = (s: string) => push(...[...s].map((c) => c.charCodeAt(0)));
	ascii('GIF89a');
	push(1, 0, 1, 0, 0x80, 0, 0); // 1x1, global colour table of 2
	push(0, 0, 0, 255, 255, 255);
	push(0x21, 0xff, 11);
	ascii('NETSCAPE2.0');
	push(3, 1, 0, 0, 0);
	push(0x21, 0xff, 11);
	ascii('XMP DataXMP');
	const xmp = '<x:xmpmeta><exif:GPSLatitude>40,1N</exif:GPSLatitude></x:xmpmeta>';
	push(xmp.length);
	ascii(xmp);
	push(0);
	push(0x21, 0xfe, 5);
	ascii('Hello');
	push(0);
	for (const delay of [50, 0]) {
		push(0x21, 0xf9, 4, 0, delay, 0, 0, 0);
		push(0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0);
		push(2, 2, 0x4c, 0x01, 0);
	}
	push(0x3b);
	return new Uint8Array(b);
}

describe('the team emoji and GIF shelf', () => {
	const bucket = () => {
		const store = new Map<string, Uint8Array>();
		return {
			store,
			r2: {
				async put(key: string, bytes: Uint8Array) {
					store.set(key, bytes);
					return {};
				}
			} as unknown as R2Bucket
		};
	};

	it('strips location from a team emoji and keeps it to leaders', async () => {
		const { store, r2 } = bucket();
		const bytes = gpsJpeg();
		expect(hasLocation('image/jpeg', bytes)).toBe(true);
		expect(await addEmoji(db, r2, sam, { code: 'lamp', label: 'Lamp', bytes })).toMatchObject({
			ok: false
		});
		const r = await addEmoji(db, r2, jordan, { code: ':lamp:', label: 'Lamp', bytes });
		expect(r.ok).toBe(true);
		const [key, stored] = [...store][0];
		expect(key).toMatch(/^chat\/emoji\/e_/);
		expect(hasLocation('image/jpeg', stored)).toBe(false);
		expect((await listShelf(db)).emoji.map((e) => e.code)).toEqual(['lamp']);
		expect(await addEmoji(db, r2, jordan, { code: 'lamp', label: 'x', bytes })).toMatchObject({
			ok: false
		});
	});

	it('drops XMP and comments from a shelf GIF and keeps its size and loop length', async () => {
		const { store, r2 } = bucket();
		const gif = xmpGif();
		expect(walkGif(gif)?.changed).toBe(true);
		const r = await addGif(db, r2, jordan, { title: 'Go', bytes: gif });
		expect(r.ok).toBe(true);
		const stored = [...store.values()][0];
		const text = String.fromCharCode(...stored);
		expect(text).not.toMatch(/XMP|GPS|Hello/);
		expect(text).toMatch(/NETSCAPE2\.0/);
		expect(walkGif(stored)?.facts).toEqual({ width: 1, height: 1, frames: 2, loopMs: 600 });
		expect((await listShelf(db)).gifs[0]).toMatchObject({ title: 'Go', width: 1, loopMs: 600 });
		expect(await addGif(db, r2, jordan, { title: 'Not a gif', bytes: gpsJpeg() })).toMatchObject({
			ok: false
		});
	});
});
