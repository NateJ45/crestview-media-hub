// Build B on the server (chat-notify.ts): what lands for a person through their own level and mute,
// reading clears it, a muted writer never notifies, a room that closed makes no notice, announcements
// (leaders, capped, into #announcements when it exists), saved messages (own only, re-checked), a
// status without dates, muting a person, the Monday digest, and what may buzz a phone. Placeholder
// names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { levelPasses } from '#lib/chat-prefs.js';
import { messageFor, pushable } from '#lib/push-rules.js';
import type { NoticeItem } from '#lib/notices.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	accessForRoom,
	createRoom,
	markRead,
	openDm,
	postMessage,
	saveChatPrefs,
	setPinned,
	setRoomPref,
	type ChatViewer,
	type OkAccess
} from './chat';
import {
	MAX_ANNOUNCEMENTS_PER_DAY,
	announceMessage,
	chatDraftsOf,
	chatHomeFor,
	chatToastsAfter,
	chatUnread,
	cleanStatus,
	digestWeek,
	listSaved,
	markAllRead,
	narrowChatPush,
	savedIds,
	saveMessage,
	setPersonMuted,
	setStatus,
	statusesFor,
	unsaveMessage
} from './chat-notify';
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

async function post(who: ChatViewer, room: string, body: string, replyTo?: number, at = NOW) {
	const r = await postMessage(db, who, await open(who, room), body, at, {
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

describe('what a level lets through', () => {
	it('lets mentions and replies through at every level but Nothing', () => {
		for (const l of ['all', 'highlights', 'mentions'] as const) {
			expect(levelPasses(l, 'mention')).toBe(true);
			expect(levelPasses(l, 'reply')).toBe(true);
		}
		expect(levelPasses('nothing', 'mention')).toBe(false);
		expect(levelPasses('nothing', 'plain')).toBe(false);
	});
	it('adds announcements and pins at Highlights, and every message at All', () => {
		expect(levelPasses('mentions', 'announcement')).toBe(false);
		expect(levelPasses('highlights', 'announcement')).toBe(true);
		expect(levelPasses('highlights', 'pinned')).toBe(true);
		expect(levelPasses('highlights', 'plain')).toBe(false);
		expect(levelPasses('all', 'plain')).toBe(true);
	});
});

describe('delivery', () => {
	it('holds a plain team message at the default level and lands it at All', async () => {
		await post(pat, 'team:av', 'Anyone around Saturday?');
		expect(await kinds(sam)).toEqual([]);
		await setRoomPref(db, sam, 'team:av', { level: 'all' }, NOW);
		expect(await kinds(sam)).toEqual(['chat-room']);
	});

	it('lands a reply to my message, grouped one item per room, with place-only push words', async () => {
		const root = await post(sam, 'team:av', 'Who has the key?');
		await post(pat, 'team:av', 'Me', root.id);
		await post(jordan, 'team:av', 'Also me', root.id);
		const items = (await chatUnread(db, sam, NOW)).drafts;
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({
			kind: 'chat-reply',
			title: '2 new replies in AV'
		});
		expect(items[0].key).toMatch(/^chat-reply:\d+:in AV\|team:av$/);
		const msg = messageFor(
			[{ ...items[0], unread: true, priority: 'answer' } as unknown as NoticeItem],
			1
		);
		expect(msg.title).toBe('New reply in AV');
		expect(`${msg.title} ${msg.body}`).not.toMatch(/Pat|Jordan|key/);
	});

	it('lands a direct message at the default, with fixed push words that name nobody', async () => {
		const dm = await openDm(db, pat, ['Sam Lee'], '', NOW);
		if (!dm.ok) throw new Error('dm');
		await post(pat, dm.id, 'Can you cover Sunday? Call me');
		const [item] = (await chatUnread(db, sam, NOW)).drafts;
		expect(item).toMatchObject({ kind: 'chat-dm', title: 'Pat sent a direct message' });
		expect(item.detail).toContain('Pat: Can you cover');
		const m = messageFor(
			[{ ...item, unread: true, priority: 'answer' } as unknown as NoticeItem],
			1
		);
		expect(m.title).toBe('New direct message');
		expect(`${m.title} ${m.body}`).not.toMatch(/Pat|cover|Call/);
		// Only the other person gets it.
		expect(await kinds(pat)).toEqual([]);
	});

	it('honours Nothing, a mute and a DM level of Mentions', async () => {
		const dm = await openDm(db, pat, ['Sam Lee'], '', NOW);
		if (!dm.ok) throw new Error('dm');
		await post(pat, dm.id, 'hello');
		expect(await kinds(sam)).toEqual(['chat-dm']);
		await setRoomPref(db, sam, dm.id, { level: 'mentions' }, NOW);
		expect(await kinds(sam)).toEqual([]);
		await setRoomPref(db, sam, dm.id, { level: 'all', mute: 'forever' }, NOW);
		expect(await kinds(sam)).toEqual([]);
		await setRoomPref(db, sam, dm.id, { mute: 'off' }, NOW);
		expect(await kinds(sam)).toEqual(['chat-dm']);
		await setRoomPref(db, sam, dm.id, { level: 'nothing' }, NOW);
		expect(await kinds(sam)).toEqual([]);
	});

	it('uses the default levels from Settings when a room has no choice of its own', async () => {
		await saveChatPrefs(db, sam, { roomLevel: 'all' });
		await post(pat, 'team:av', 'first');
		expect(await kinds(sam)).toEqual(['chat-room']);
		await saveChatPrefs(db, sam, { roomLevel: 'nothing' });
		expect(await kinds(sam)).toEqual([]);
	});

	it('is cleared by reading the room', async () => {
		await setRoomPref(db, sam, 'team:av', { level: 'all' }, NOW);
		const m = await post(pat, 'team:av', 'news');
		expect(await kinds(sam)).toEqual(['chat-room']);
		await markRead(db, sam, await open(sam, 'team:av'), m.id, NOW);
		expect(await kinds(sam)).toEqual([]);
	});

	it('never notifies for a muted writer, and mutes only for the one who muted', async () => {
		const root = await post(sam, 'team:av', 'Who has the key?');
		await post(pat, 'team:av', 'Me', root.id);
		expect(await setPersonMuted(db, sam, 'Pat Kim', true, NOW)).toBe(true);
		expect(await kinds(sam)).toEqual([]);
		expect(await setPersonMuted(db, sam, 'Sam Lee', true, NOW)).toBe(false);
		await setPersonMuted(db, sam, 'Pat Kim', false, NOW);
		expect(await kinds(sam)).toEqual(['chat-reply']);
		// Nobody else was ever affected.
		const other = await chatUnread(db, jordan, NOW);
		expect(other.drafts).toEqual([]);
	});

	it('makes no notice for a room the person can no longer open', async () => {
		const root = await post(sam, 'team:av', 'Who has the key?');
		await post(pat, 'team:av', 'Me', root.id);
		expect(await kinds(sam)).toEqual(['chat-reply']);
		await settings({ teamChat: false });
		expect(await kinds(sam)).toEqual([]);
		expect(await chatHomeFor(db, sam, NOW)).toBeNull();
	});
});

describe('announcements', () => {
	it('are for leaders, land at Highlights and above, and never in a DM', async () => {
		const m = await post(jordan, 'team:av', 'Rehearsal moves to 8:30 this week');
		expect(await announceMessage(db, sam, m.id, {}, NOW)).toMatchObject({ ok: false });
		expect(await announceMessage(db, jordan, m.id, {}, NOW)).toMatchObject({ ok: true });
		expect(await announceMessage(db, jordan, m.id, {}, NOW)).toMatchObject({ ok: false });
		// Mentions level (the default) holds it back; Highlights lets it through.
		expect(await kinds(sam)).toEqual([]);
		await setRoomPref(db, sam, 'team:av', { level: 'highlights' }, NOW);
		const [d] = (await chatUnread(db, sam, NOW)).drafts;
		expect(d).toMatchObject({ kind: 'chat-announcement', title: 'Announcement in AV' });
		const home = await chatHomeFor(db, sam, NOW);
		expect(home?.announcement).toMatchObject({ who: 'Jordan', place: 'in AV', unread: true });
		const dm = await openDm(db, pat, ['Sam Lee'], '', NOW);
		if (!dm.ok) throw new Error('dm');
		const dmMsg = await post(pat, dm.id, 'hi');
		expect(await announceMessage(db, jordan, dmMsg.id, {}, NOW)).toMatchObject({ ok: false });
	});

	it('goes into #announcements when that room exists, and is capped per day', async () => {
		const made = await createRoom(db, jordan, { team: 'everyone', title: 'Announcements' }, NOW);
		if (!made.ok) throw new Error('room');
		const m = await post(jordan, 'team:av', 'Please read the new guide');
		const r = await announceMessage(db, jordan, m.id, {}, NOW);
		expect(r).toMatchObject({ ok: true, roomId: made.id, copied: true });
	});

	it('stops at the daily cap', async () => {
		for (let i = 0; i < MAX_ANNOUNCEMENTS_PER_DAY; i++) {
			const x = await post(
				jordan,
				'team:av',
				`Notice ${i}`,
				undefined,
				new Date(NOW.getTime() + i * 61_000)
			);
			expect(await announceMessage(db, jordan, x.id, {}, NOW)).toMatchObject({ ok: true });
		}
		const extra = await post(
			jordan,
			'team:av',
			'One more',
			undefined,
			new Date(NOW.getTime() + 600_000)
		);
		expect(await announceMessage(db, jordan, extra.id, {}, NOW)).toMatchObject({ ok: false });
	});
});

describe('home and toasts', () => {
	it('counts mentions, replies and direct messages, and says nothing when there is nothing', async () => {
		expect(await chatHomeFor(db, sam, NOW)).toBeNull();
		const root = await post(sam, 'team:av', 'Who has the key?');
		await post(pat, 'team:av', 'Me', root.id);
		const dm = await openDm(db, pat, ['Sam Lee'], '', NOW);
		if (!dm.ok) throw new Error('dm');
		await post(pat, dm.id, 'hi');
		const h = await chatHomeFor(db, sam, NOW);
		expect(h).toMatchObject({ mentions: 0, replies: 1, dms: 1, announcement: null });
	});

	it('offers a toast only for what landed after the last one, with a first name and first words', async () => {
		const dm = await openDm(db, pat, ['Sam Lee'], '', NOW);
		if (!dm.ok) throw new Error('dm');
		const a = await post(pat, dm.id, 'first');
		const t1 = await chatToastsAfter(db, sam, 0, NOW);
		expect(t1.toasts).toHaveLength(1);
		expect(t1.toasts[0]).toMatchObject({ who: 'Pat', words: 'first' });
		const t2 = await chatToastsAfter(db, sam, t1.newest, NOW);
		expect(t2.toasts).toEqual([]);
		await post(pat, dm.id, 'second');
		const t3 = await chatToastsAfter(db, sam, a.id, NOW);
		expect(t3.toasts.map((t) => t.words)).toEqual(['second']);
	});

	it('marks every room read in one go', async () => {
		await setRoomPref(db, sam, 'team:av', { level: 'all' }, NOW);
		await post(pat, 'team:av', 'one');
		await post(jordan, 'team:av', 'two');
		expect(await kinds(sam)).toEqual(['chat-room']);
		expect(await markAllRead(db, sam, NOW)).toBeGreaterThan(0);
		expect(await kinds(sam)).toEqual([]);
	});
});

describe('highlights and the digest', () => {
	it('lands a pinned message at Highlights', async () => {
		const m = await post(jordan, 'team:av', 'The rule for Sundays');
		await setPinned(db, jordan, m.id, true, NOW);
		await setRoomPref(db, sam, 'team:av', { level: 'highlights' }, NOW);
		expect(await kinds(sam)).toEqual(['chat-room']);
	});

	it('shows the digest Monday to Wednesday only, with counts and pins, once per week key', async () => {
		expect(digestWeek(new Date('2026-12-07T15:00:00Z'))).toBe('2026-12-07');
		expect(digestWeek(new Date('2026-12-09T15:00:00Z'))).toBe('2026-12-07');
		expect(digestWeek(new Date('2026-12-10T15:00:00Z'))).toBeNull();
		expect(digestWeek(new Date('2026-12-06T15:00:00Z'))).toBeNull();
		const m = await post(pat, 'team:av', 'A thing');
		await setPinned(db, jordan, m.id, true, NOW);
		const [d] = await chatDraftsOf('chat-digest', db, sam, NOW);
		expect(d.key).toBe('chat-digest:2026-12-07');
		expect(d.detail).toContain('AV team 1');
		expect(d.detail).toContain('1 pinned');
		expect(await chatDraftsOf('chat-digest', db, sam, new Date('2026-12-10T15:00:00Z'))).toEqual(
			[]
		);
		// A room set to Nothing is not followed.
		await setRoomPref(db, sam, 'team:av', { level: 'nothing' }, NOW);
		expect(await chatDraftsOf('chat-digest', db, sam, NOW)).toEqual([]);
	});
});

describe('saved messages', () => {
	it("are the person's own, taken back without deleting, and gone from view when the room closes", async () => {
		const m = await post(pat, 'team:av', 'Keep this one');
		expect(await saveMessage(db, sam, m.id, NOW)).toEqual({ ok: true });
		expect(await savedIds(db, sam)).toEqual([m.id]);
		expect(await savedIds(db, pat)).toEqual([]);
		const [item] = await listSaved(db, sam, NOW);
		expect(item).toMatchObject({ who: 'Pat', words: 'Keep this one' });
		expect(await unsaveMessage(db, sam, m.id, NOW)).toBe(true);
		expect(await listSaved(db, sam, NOW)).toEqual([]);
		const row = db.raw
			.prepare(`SELECT removed_at FROM chat_saved WHERE person = ? AND message_id = ?`)
			.get('Sam Lee', m.id) as { removed_at: string | null };
		expect(row.removed_at).toBeTruthy();
		await saveMessage(db, sam, m.id, NOW);
		await settings({ teamChat: false });
		expect(await listSaved(db, sam, NOW)).toEqual([]);
	});

	it('refuses a message in a room the person cannot open', async () => {
		const dm = await openDm(db, pat, ['Jordan Bell'], '', NOW);
		if (!dm.ok) throw new Error('dm');
		const m = await post(pat, dm.id, 'private');
		expect(await saveMessage(db, sam, m.id, NOW)).toMatchObject({ ok: false });
	});
});

describe('status', () => {
	it('keeps plain words and refuses dates and links', () => {
		expect(cleanStatus('In the booth on Sundays')).toEqual({
			ok: true,
			status: 'In the booth on Sundays'
		});
		expect(cleanStatus('Away until Dec 20')).toMatchObject({ ok: false });
		expect(cleanStatus('Back 12/20')).toMatchObject({ ok: false });
		expect(cleanStatus('see https://example.com')).toMatchObject({ ok: false });
		expect(cleanStatus('x'.repeat(61))).toMatchObject({ ok: false });
		expect(cleanStatus('')).toEqual({ ok: true, status: '' });
	});
	it('is saved for the person only and cleared with empty words', async () => {
		await setStatus(db, sam, 'Learning the desk', NOW);
		expect((await statusesFor(db, ['Sam Lee', 'Pat Kim'], NOW)).get('Sam Lee')).toBe(
			'Learning the desk'
		);
		expect((await statusesFor(db, ['Pat Kim'], NOW)).size).toBe(0);
		await setStatus(db, sam, '', NOW);
		expect((await statusesFor(db, ['Sam Lee'], NOW)).size).toBe(0);
	});
});

describe('what may buzz a phone', () => {
	const item = (kind: string, room: string, id = 1) => ({
		kind,
		key: `${kind}:${id}:in AV|${room}`
	});
	it('holds chat during a live run except a mention in that Sunday crew room', () => {
		const items = [
			item('chat-room', 'team:av'),
			item('chat-mention', 'team:av', 2),
			item('chat-mention', 'sunday:2026-12-13:9', 3),
			{ kind: 'ask', key: 'ask:1' }
		];
		expect(narrowChatPush(items, { live: true, recentRooms: new Set() }).map((i) => i.key)).toEqual(
			['chat-mention:3:in AV|sunday:2026-12-13:9', 'ask:1']
		);
		expect(narrowChatPush(items, { live: false, recentRooms: new Set() })).toHaveLength(4);
	});
	it('sends one push per room per few minutes', () => {
		const items = [item('chat-dm', 'dm:x'), item('chat-room', 'team:av', 2)];
		expect(
			narrowChatPush(items, { live: false, recentRooms: new Set(['team:av']) }).map((i) => i.kind)
		).toEqual(['chat-dm']);
	});
	it('pushes only the new kinds that need the person, and never a report', () => {
		const mk = (kind: string) => ({ kind, priority: 'answer', unread: true }) as NoticeItem;
		for (const k of ['chat-reply', 'chat-dm', 'chat-room', 'chat-announcement'])
			expect(pushable(mk(k))).toBe(true);
		expect(pushable(mk('chat-report'))).toBe(false);
		expect(pushable({ kind: 'chat-digest', priority: 'fyi', unread: true })).toBe(false);
	});
});
