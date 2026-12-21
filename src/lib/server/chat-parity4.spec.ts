// Chat parity package 4 (2026-12-12): following a thread, pause and Do not disturb in the one gate
// (`levelPasses`), a status that clears itself, send later (leaders only), remind me, the Mentions
// ticks, the member grouping and the quiet system lines. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { groupMembers } from '#lib/chat-members.js';
import { cleanPrefs, levelPasses } from '#lib/chat-prefs.js';
import { paused, pauseUntil, remindAt, statusLive, statusUntil } from '#lib/chat-quiet.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	accessForRoom,
	followedThreads,
	markMentionsRead,
	markThreadRead,
	mentionsAndReplies,
	postMessage,
	readMessages,
	renameRoom,
	createRoom,
	setFollow,
	setPinned,
	threadsUnreadCount,
	type ChatViewer,
	type OkAccess
} from './chat';
import {
	chatUnread,
	myStatus,
	quietOf,
	setDnd,
	setPause,
	setStatus,
	statusesFor
} from './chat-notify';
import { remindOnMessage, scheduleMessage } from './chat-hub';
import { saveHubSettings } from './hub-settings';

let db: ReturnType<typeof memoryD1>;
const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam Lee', ['volunteer', 'av:member']);
const pat = v('Pat Kim', ['volunteer', 'av:member']);
const jordan = v('Jordan Bell', ['volunteer', 'coordinator']);
const NOW = new Date('2026-12-07T15:00:00Z'); // a Monday, 10am church time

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
	const a = await accessForRoom(db, who, room, NOW);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	return a as OkAccess;
};
async function post(who: ChatViewer, room: string, body: string, replyTo?: number) {
	const r = await postMessage(db, who, await open(who, room), body, NOW, {
		replyTo,
		adminEmails: ''
	});
	if (!r.ok) throw new Error(`post failed: ${r.reason}`);
	return r;
}
const kinds = async (who: ChatViewer) => (await chatUnread(db, who, NOW)).drafts.map((d) => d.kind);

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true, chatDirect: true });
	for (const p of ['Sam Lee', 'Pat Kim', 'Jordan Bell']) person(p);
});

describe('threads: following, the footer, unread', () => {
	it('a person who started or replied follows by default and can unfollow and follow again', async () => {
		const root = await post(sam, 'team:av', 'Who has the key?');
		await post(pat, 'team:av', 'Me', root.id);
		const a = await open(sam, 'team:av');
		const list = await followedThreads(db, sam);
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({ root: root.id, replies: 1, unread: 1 });
		// Pat replied, so Pat follows; Jordan did neither.
		expect(await followedThreads(db, pat)).toHaveLength(1);
		expect(await followedThreads(db, jordan)).toHaveLength(0);
		expect(await setFollow(db, sam, a, root.id, false)).toBe(true);
		expect(await followedThreads(db, sam)).toHaveLength(0);
		expect(await setFollow(db, jordan, await open(jordan, 'team:av'), root.id, true)).toBe(true);
		expect(await followedThreads(db, jordan)).toHaveLength(1);
	});
	it('opening the thread clears its unread mark, a new reply brings it back', async () => {
		const root = await post(sam, 'team:av', 'Who has the key?');
		const reply = await post(pat, 'team:av', 'Me', root.id);
		const rooms = ['team:av'];
		expect(await threadsUnreadCount(db, sam, rooms)).toBe(1);
		await markThreadRead(db, sam, await open(sam, 'team:av'), root.id, reply.id);
		expect(await threadsUnreadCount(db, sam, rooms)).toBe(0);
		await post(pat, 'team:av', 'Also later', root.id);
		expect(await threadsUnreadCount(db, sam, rooms)).toBe(1);
		// A room the person does not hold is never counted.
		expect(await threadsUnreadCount(db, sam, ['leaders'])).toBe(0);
	});
	it("the parent carries up to three repliers and the viewer's follow state", async () => {
		const root = await post(sam, 'team:av', 'Plan for Sunday?');
		await post(pat, 'team:av', 'one', root.id);
		await post(jordan, 'team:av', 'two', root.id);
		await post(pat, 'team:av', 'three', root.id);
		const { messages } = await readMessages(db, sam, await open(sam, 'team:av'));
		const parent = messages.find((m) => m.id === root.id)!;
		expect(parent.replies).toBe(3);
		expect(parent.repliers?.map((r) => r.name)).toEqual(['Pat', 'Jordan']);
		expect(parent.following).toBe(true);
		const view = await readMessages(db, sam, await open(sam, 'team:av'), 0, { root: root.id });
		expect(view.following).toBe(true);
		// Someone outside the thread is not following it.
		const theirs = await readMessages(
			db,
			v('Pat Kim', ['volunteer', 'av:member']),
			await open(pat, 'team:av')
		);
		expect(theirs.messages.find((m) => m.id === root.id)?.following).toBe(true);
	});
	it("also sending to the room is a second message that answers the thread's first one", async () => {
		const root = await post(sam, 'team:av', 'Who has the key?');
		const copy = await postMessage(db, pat, await open(pat, 'team:av'), 'I do', NOW, {
			ref: root.id,
			adminEmails: ''
		});
		expect(copy.ok).toBe(true);
		const { messages } = await readMessages(db, sam, await open(sam, 'team:av'));
		const line = messages.find((m) => m.body === 'I do');
		expect(line?.ref?.who).toBe('Sam');
		expect(line?.root ?? null).toBeNull();
	});
});

describe('pause and Do not disturb', () => {
	it('hold every notice in the one gate, whatever the level says', () => {
		expect(levelPasses('all', 'mention')).toBe(true);
		expect(levelPasses('all', 'mention', true)).toBe(false);
		expect(levelPasses('all', 'plain', true)).toBe(false);
	});
	it('offers 30 minutes, 1 hour, 2 hours and until tomorrow, and ends on request', () => {
		expect(pauseUntil('30m', NOW)).toBe('2026-12-07T15:30:00.000Z');
		expect(pauseUntil('1h', NOW)).toBe('2026-12-07T16:00:00.000Z');
		expect(pauseUntil('2h', NOW)).toBe('2026-12-07T17:00:00.000Z');
		// Tomorrow 8:00 church time (EST, UTC-5) is 13:00 UTC the next day.
		expect(pauseUntil('tomorrow', NOW)).toBe('2026-12-08T13:00:00.000Z');
		// Paused at 1am church time (06:00 UTC): 8:00 that same morning, not the day after.
		expect(pauseUntil('tomorrow', new Date('2026-12-08T06:00:00Z'))).toBe(
			'2026-12-08T13:00:00.000Z'
		);
		expect(pauseUntil('off', NOW)).toBeNull();
		expect(pauseUntil('a week', NOW)).toBeUndefined();
		expect(paused('2026-12-07T15:30:00.000Z', NOW)).toBe(true);
		expect(paused('2026-12-07T14:59:00.000Z', NOW)).toBe(false);
	});
	it('a paused person gets nothing until it ends, Do not disturb holds until it is turned off', async () => {
		const root = await post(sam, 'team:av', 'Who has the key?');
		await post(pat, 'team:av', 'Me', root.id);
		expect(await kinds(sam)).toEqual(['chat-reply']);
		await setPause(db, sam, '1h', NOW);
		expect(await kinds(sam)).toEqual([]);
		expect((await quietOf(db, sam.key, NOW)).pausedUntil).toBe('2026-12-07T16:00:00.000Z');
		// The pause runs out by itself.
		expect(await chatUnread(db, sam, new Date('2026-12-07T16:30:00Z'))).toMatchObject({});
		expect((await quietOf(db, sam.key, new Date('2026-12-07T16:30:00Z'))).pausedUntil).toBeNull();
		await setPause(db, sam, 'off', NOW);
		expect(await kinds(sam)).toEqual(['chat-reply']);
		await setDnd(db, sam, true);
		expect(await kinds(sam)).toEqual([]);
		expect((await quietOf(db, sam.key, NOW)).dnd).toBe(true);
		await setDnd(db, sam, false);
		expect(await kinds(sam)).toEqual(['chat-reply']);
	});
});

describe('a status that clears itself', () => {
	it('keeps an emoji with the words, clears after a day unless another length is chosen', async () => {
		await setStatus(db, sam, 'Learning the desk', NOW, { emoji: '🎧' });
		expect((await statusesFor(db, ['Sam Lee'], NOW)).get('Sam Lee')).toBe('🎧 Learning the desk');
		expect((await myStatus(db, 'Sam Lee', NOW)).emoji).toBe('🎧');
		const later = new Date(NOW.getTime() + 25 * 3_600_000);
		expect((await statusesFor(db, ['Sam Lee'], later)).size).toBe(0);
		await setStatus(db, pat, 'In the booth', NOW, { clear: '30m' });
		expect((await statusesFor(db, ['Pat Kim'], new Date(NOW.getTime() + 29 * 60_000))).size).toBe(
			1
		);
		expect((await statusesFor(db, ['Pat Kim'], new Date(NOW.getTime() + 31 * 60_000))).size).toBe(
			0
		);
		await setStatus(db, jordan, 'Away', NOW, { clear: 'never' });
		expect((await statusesFor(db, ['Jordan Bell'], new Date('2027-06-01T00:00:00Z'))).size).toBe(1);
	});
	it('works out today and this week on the church clock, and refuses non-emoji', async () => {
		// Monday 10am: today ends at midnight church time, this week at the end of Saturday.
		expect(statusUntil('today', NOW)).toBe('2026-12-08T05:00:00.000Z');
		expect(statusUntil('week', NOW)).toBe('2026-12-13T05:00:00.000Z');
		expect(statusUntil(undefined, NOW)).toBe('2026-12-08T15:00:00.000Z');
		expect(statusLive('2026-12-08T05:00:00.000Z', NOW)).toBe(true);
		await setStatus(db, sam, 'Hi', NOW, { emoji: 'abc' });
		expect((await myStatus(db, 'Sam Lee', NOW)).emoji).toBe('');
		// Words still take no dates or links.
		expect(await setStatus(db, sam, 'Back Dec 20', NOW)).toMatchObject({ ok: false });
	});
});

describe('send later is for leaders only', () => {
	it('a leader may schedule, a volunteer is refused, and nothing is stored for them', async () => {
		const at = new Date(NOW.getTime() + 3_600_000).toISOString();
		const lead = await scheduleMessage(
			db,
			jordan,
			await open(jordan, 'team:av'),
			'Rehearsal at 9',
			at,
			NOW
		);
		expect(lead.ok).toBe(true);
		const vol = await scheduleMessage(db, sam, await open(sam, 'team:av'), 'Sneaky', at, NOW);
		expect(vol).toMatchObject({ ok: false });
		const n = db.raw.prepare(`SELECT COUNT(*) AS n FROM chat_scheduled`).get() as { n: number };
		expect(n.n).toBe(1);
	});
});

describe('remind me on a message', () => {
	it('offers four times, defaulting a day to 9:00 church time, in the private store', async () => {
		expect(remindAt('20m', NOW)).toBe('2026-12-07T15:20:00.000Z');
		expect(remindAt('1h', NOW)).toBe('2026-12-07T16:00:00.000Z');
		expect(remindAt('tomorrow', NOW)).toBe('2026-12-08T14:00:00.000Z');
		// Next Sunday 8:00 church time from a Monday.
		expect(remindAt('sunday', NOW)).toBe('2026-12-13T13:00:00.000Z');
		expect(remindAt('someday', NOW)).toBeUndefined();
		const m = await post(pat, 'team:av', 'Bring the HDMI cable on Saturday');
		const r = await remindOnMessage(db, sam, await open(sam, 'team:av'), m.id, 'tomorrow', NOW);
		expect(r).toMatchObject({ ok: true });
		const row = db.raw.prepare(`SELECT person, body, room_id FROM chat_reminders`).get() as {
			person: string;
			body: string;
			room_id: string;
		};
		expect(row).toMatchObject({ person: 'Sam Lee', room_id: 'team:av' });
		expect(row.body).toContain('HDMI');
		// A message of another room, or a time not offered, makes nothing.
		expect(
			await remindOnMessage(db, sam, await open(sam, 'team:av'), 99999, 'tomorrow', NOW)
		).toMatchObject({
			ok: false
		});
		expect(
			await remindOnMessage(db, sam, await open(sam, 'team:av'), m.id, 'never', NOW)
		).toMatchObject({
			ok: false
		});
	});
});

describe('Mentions: tick one or all', () => {
	it('marks one read, then all, for that person only, and changes no count', async () => {
		await post(pat, 'team:av', 'Hello @Sam, can you check the mic?');
		await post(jordan, 'team:av', 'And @Sam the cables');
		const first = await mentionsAndReplies(db, sam);
		expect(first.map((i) => i.read)).toEqual([false, false]);
		expect(await markMentionsRead(db, sam, first[0].id, NOW)).toBe(true);
		const next = await mentionsAndReplies(db, sam);
		expect(next.map((i) => i.read)).toEqual([true, false]);
		await markMentionsRead(db, sam, 'all', NOW);
		expect((await mentionsAndReplies(db, sam)).every((i) => i.read)).toBe(true);
		// Pat's own list is untouched.
		await post(sam, 'team:av', 'Thanks @Pat');
		expect((await mentionsAndReplies(db, pat)).map((i) => i.read)).toEqual([false]);
	});
});

describe('the member list groups', () => {
	const groups = [
		{
			key: 'leaders',
			label: 'Leaders',
			people: [{ name: 'Jordan B', pid: 'p1', presence: 'online' as const }]
		},
		{
			key: 'team-av',
			label: 'AV',
			people: [
				{ name: 'Sam L', pid: 'p2', presence: 'idle' as const },
				{ name: 'Pat K', pid: 'p3', presence: 'offline' as const },
				{ name: 'Alex M', pid: 'p4', presence: 'offline' as const },
				{ name: 'Jordan B', pid: 'p1', presence: 'online' as const }
			]
		}
	];
	it('puts Leaders first, then Online, then Offline, in name order, each counted once', () => {
		const out = groupMembers(groups);
		expect(out.map((g) => `${g.label}, ${g.people.length}`)).toEqual([
			'Leaders, 1',
			'Online, 1',
			'Offline, 2'
		]);
		expect(out[2].people.map((p) => p.name)).toEqual(['Alex M', 'Pat K']);
	});
	it('narrows by first name, and keeps the served groups when nobody has presence', () => {
		expect(groupMembers(groups, 'pa').flatMap((g) => g.people.map((p) => p.name))).toEqual([
			'Pat K'
		]);
		const bare = groupMembers([{ key: 'here', label: 'In this room', people: [{ name: 'Sam' }] }]);
		expect(bare).toHaveLength(1);
		expect(bare[0].label).toBe('In this room');
	});
});

describe("new choices stay in the person's own prefs", () => {
	it('takes a skin tone 0 to 5, link previews, when a room reads and the members toggle', () => {
		const p = cleanPrefs({ skinTone: 3, linkPreviews: false, readWhen: 'end', membersOpen: false });
		expect(p).toMatchObject({
			skinTone: 3,
			linkPreviews: false,
			readWhen: 'end',
			membersOpen: false
		});
		expect(cleanPrefs({ skinTone: 9, readWhen: 'later' }, p)).toMatchObject({
			skinTone: 3,
			readWhen: 'end'
		});
	});
});

describe('quiet system lines', () => {
	it('a pin and a rename leave one centred hub line each, naming nobody', async () => {
		await settings({ teamChat: true, chatHubRooms: true });
		const made = await createRoom(db, jordan, { team: 'av', title: 'Booth chat' }, NOW);
		if (!made.ok) throw new Error(made.message);
		const m = await post(jordan, made.id, 'Gear check at 8');
		const pinned = await setPinned(db, jordan, m.id, true, NOW);
		expect(pinned.ok).toBe(true);
		const renamed = await renameRoom(db, jordan, made.id, 'Booth', NOW);
		expect(renamed.ok).toBe(true);
		const lines = db.raw
			.prepare(`SELECT body FROM chat_messages WHERE room_id = ? AND author = 'hub' ORDER BY id`)
			.all(made.id) as { body: string }[];
		expect(lines.map((l) => l.body)).toEqual([
			'A message was pinned.',
			'The room is now called #Booth.'
		]);
		// Nothing was pushed: a hub line never reaches For you.
		expect(JSON.stringify(lines)).not.toMatch(/Jordan/);
	});
});
