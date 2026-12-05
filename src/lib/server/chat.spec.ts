// Team chat, step 1: threads on shoots and events (docs/CHAT-PLAN.md). Access comes from the thing
// a thread is about, the switch and the under-18 setting gate everything, the per-person limit
// holds, take-down and hide keep the words for leaders, read markers only move forward, and the
// socket carries a counter and a ticket that names no one. Placeholder names only.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { MAX_BODY, RATE_PER_MINUTE, cleanBody, segments } from '#lib/chat.js';
import { chatNudge, signChatTicket, verifyChatTicket } from '../../../workers/realtime/src/chat.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	accessForRoom,
	chatTicket,
	markRead,
	postMessage,
	readMessages,
	setHidden,
	takeDown,
	threadRoomAccess,
	type ChatViewer,
	type RoomAccess
} from './chat';
import { saveEvent } from './events';
import { saveHubSettings } from './hub-settings';
import { markMinor } from './minors';

let db: ReturnType<typeof memoryD1>;
type Ok = Extract<RoomAccess, { ok: true }>;

const viewer = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const member = viewer('Sam', ['volunteer', 'creative:member']);
const other = viewer('Pat', ['volunteer', 'creative:member']);
const avOnly = viewer('Alex', ['volunteer', 'av:member']);
const leader = viewer('Jordan', ['volunteer', 'coordinator']);

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Pat');
}

async function shoot(id = 'sh1', status = 'open') {
	db.raw
		.prepare(
			`INSERT INTO shoots (id, date, start, title, kind, needs, status, created_by, created_at, updated_at)
			 VALUES (?, '2026-12-20', '10:00', 'Carol shoot', 'photo', 2, ?, 'Jordan', '2026-12-01', '2026-12-01')`
		)
		.run(id, status);
}

async function event(over: { team?: 'creative' | 'av'; draft?: boolean } = {}) {
	const r = await saveEvent(
		db,
		null,
		{
			team: over.team ?? 'creative',
			title: 'Carol night',
			date: '2026-12-22',
			start: '18:00',
			endTime: null,
			place: 'Hall',
			notes: '',
			roles: [{ id: '', name: 'Photos', needs: 1, jobKey: null }],
			draft: over.draft
		} as Parameters<typeof saveEvent>[2],
		'Jordan'
	);
	if (!r.ok) throw new Error(r.problem);
	return r.event.id;
}

const open = async (v: ChatViewer, kind: string, id: string) => {
	const a = await threadRoomAccess(db, v, kind, id);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	return a as Ok;
};

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true });
	await shoot();
});

describe('who may open a thread', () => {
	it('is refused for everyone while the switch is off', async () => {
		await settings({ teamChat: false });
		for (const v of [member, leader])
			expect(await threadRoomAccess(db, v, 'shoot', 'sh1')).toEqual({ ok: false, reason: 'off' });
	});

	it('follows the shoot board: Creative and leaders yes, an AV-only volunteer no', async () => {
		expect((await threadRoomAccess(db, member, 'shoot', 'sh1')).ok).toBe(true);
		expect((await threadRoomAccess(db, leader, 'shoot', 'sh1')).ok).toBe(true);
		expect(await threadRoomAccess(db, avOnly, 'shoot', 'sh1')).toEqual({
			ok: false,
			reason: 'forbidden'
		});
		expect(await threadRoomAccess(db, member, 'shoot', 'nope')).toEqual({
			ok: false,
			reason: 'missing'
		});
		expect(await threadRoomAccess(db, member, 'fault', 'sh1')).toEqual({
			ok: false,
			reason: 'missing'
		});
		expect(await threadRoomAccess(db, member, 'shoot', '../x')).toEqual({
			ok: false,
			reason: 'missing'
		});
	});

	it('follows the event: its team, never another team, never a draft for a non-manager', async () => {
		const mine = await event({ team: 'creative' });
		const avEvent = await event({ team: 'av' });
		expect((await threadRoomAccess(db, member, 'event', mine)).ok).toBe(true);
		expect((await threadRoomAccess(db, member, 'event', avEvent)).ok).toBe(false);
		expect((await threadRoomAccess(db, leader, 'event', avEvent)).ok).toBe(true);
		const draft = await event({ team: 'creative', draft: true });
		expect((await threadRoomAccess(db, member, 'event', draft)).ok).toBe(false);
		expect((await threadRoomAccess(db, leader, 'event', draft)).ok).toBe(true);
	});

	it('is refused for someone signed in with no chat capability', async () => {
		const guest = { key: 'guest:u1', rota: null, roles: ['guest', 'editor'] as AnyRole[] };
		expect((await threadRoomAccess(db, guest, 'shoot', 'sh1')).ok).toBe(false);
	});

	it('keeps under-18s out while chatMinors is off, and lets them in when it is on', async () => {
		db.raw.prepare(`INSERT INTO people (rota, sort, status) VALUES ('Sam', 1, 'On rota')`).run();
		expect((await markMinor(db, 'Sam', '2028-03', 'Pat')).ok).toBe(true);
		expect(await threadRoomAccess(db, member, 'shoot', 'sh1')).toEqual({
			ok: false,
			reason: 'minor'
		});
		expect((await threadRoomAccess(db, other, 'shoot', 'sh1')).ok).toBe(true);
		await settings({ teamChat: true, chatMinors: true });
		expect((await threadRoomAccess(db, member, 'shoot', 'sh1')).ok).toBe(true);
	});

	it('leaves a thread read only once its shoot is archived', async () => {
		await shoot('old', 'archived');
		const a = await open(member, 'shoot', 'old');
		expect(a.mayPost).toBe(false);
		expect(await postMessage(db, member, a, 'Hello')).toEqual({ ok: false, reason: 'closed' });
	});
});

describe('posting', () => {
	it('makes the room on the first post, stores plain text and counts the change', async () => {
		const a = await open(member, 'shoot', 'sh1');
		expect(await readMessages(db, member, a)).toMatchObject({ messages: [], rev: 0 });
		const r = await postMessage(
			db,
			member,
			a,
			'  <b>Bring the spare HDMI</b> https://example.org/x.  '
		);
		expect(r).toMatchObject({ ok: true, rev: 1 });
		const v = await readMessages(db, other, await open(other, 'shoot', 'sh1'));
		expect(v.messages).toHaveLength(1);
		expect(v.messages[0]).toMatchObject({
			who: 'Sam',
			mine: false,
			state: 'shown',
			body: '<b>Bring the spare HDMI</b> https://example.org/x.'
		});
		expect(JSON.stringify(v)).not.toContain('"author"');
		expect(v.unread).toBe(1);
	});

	it('cleans, limits and links safely', () => {
		expect(cleanBody('   ')).toEqual({ ok: false, problem: 'empty' });
		expect(cleanBody('x'.repeat(MAX_BODY + 1))).toEqual({ ok: false, problem: 'long' });
		expect(cleanBody('a\u0000‮b\n\n\n\nc')).toEqual({ ok: true, body: 'ab\n\nc' });
		expect(segments('see https://example.org/a. and javascript:alert(1) now')).toEqual([
			{ t: 'text', v: 'see ' },
			{ t: 'link', v: 'https://example.org/a', href: 'https://example.org/a' },
			{ t: 'text', v: '. and javascript:alert(1) now' }
		]);
	});

	it('holds a per-person limit in one guarded insert, and frees it after a minute', async () => {
		const a = await open(member, 'shoot', 'sh1');
		const t0 = new Date('2026-12-04T10:00:00Z');
		const sent = await Promise.all(
			Array.from({ length: RATE_PER_MINUTE + 4 }, (_, i) =>
				postMessage(db, member, a, `m${i}`, new Date(t0.getTime() + i))
			)
		);
		expect(sent.filter((r) => r.ok)).toHaveLength(RATE_PER_MINUTE);
		expect(sent.find((r) => !r.ok)).toEqual({ ok: false, reason: 'rate' });
		// Someone else is not held back by Sam's limit.
		const b = await open(other, 'shoot', 'sh1');
		expect((await postMessage(db, other, b, 'Hi', t0)).ok).toBe(true);
		expect((await postMessage(db, member, a, 'later', new Date(t0.getTime() + 61_000))).ok).toBe(
			true
		);
	});

	it('refuses an empty or too long message without storing it', async () => {
		const a = await open(member, 'shoot', 'sh1');
		expect(await postMessage(db, member, a, '')).toEqual({ ok: false, reason: 'empty' });
		expect(await postMessage(db, member, a, 'x'.repeat(MAX_BODY + 1))).toEqual({
			ok: false,
			reason: 'long'
		});
		expect(await db.prepare(`SELECT COUNT(*) AS n FROM chat_messages`).first()).toEqual({ n: 0 });
	});
});

describe('taking down and hiding', () => {
	async function one() {
		const a = await open(member, 'shoot', 'sh1');
		const r = await postMessage(db, member, a, 'A private-ish thought');
		if (!r.ok) throw new Error('post');
		return r.id;
	}
	const seen = async (v: ChatViewer) =>
		(await readMessages(db, v, await open(v, 'shoot', 'sh1'))).messages[0];

	it('lets only the writer take their own message down; the team loses the words, leaders keep them', async () => {
		const id = await one();
		expect(await takeDown(db, other, id)).toEqual({ ok: false });
		expect((await seen(other)).state).toBe('shown');
		const r = await takeDown(db, member, id);
		expect(r).toMatchObject({ ok: true, rev: 2, roomId: 'thread:shoot:sh1' });
		expect(await seen(other)).toMatchObject({ state: 'down', body: '', record: false });
		expect(await seen(member)).toMatchObject({ state: 'down', body: '' });
		expect(await seen(leader)).toMatchObject({
			state: 'down',
			body: 'A private-ish thought',
			record: true
		});
		expect(await takeDown(db, member, id)).toEqual({ ok: false });
		// Nothing was deleted.
		expect(await db.prepare(`SELECT COUNT(*) AS n FROM chat_messages`).first()).toEqual({ n: 1 });
	});

	it('lets only a moderator hide and unhide, and audits ids only', async () => {
		const id = await one();
		expect(await setHidden(db, other, id, true)).toEqual({ ok: false });
		expect(await setHidden(db, leader, id, true)).toMatchObject({ ok: true });
		expect(await seen(other)).toMatchObject({ state: 'hidden', body: '' });
		expect(await setHidden(db, leader, id, false)).toMatchObject({ ok: true });
		expect((await seen(other)).state).toBe('shown');
		const rows = (await db.prepare(`SELECT who, action, detail FROM audit ORDER BY at`).all())
			.results;
		const chat = rows.filter((r) => String(r.action).startsWith('chat.'));
		expect(chat.map((r) => r.action)).toEqual(['chat.hide', 'chat.unhide']);
		for (const r of chat) expect(String(r.detail)).not.toMatch(/thought|Sam/);
	});

	it('is refused once the person can no longer open the room', async () => {
		const id = await one();
		await settings({ teamChat: false });
		expect(await takeDown(db, member, id)).toEqual({ ok: false });
		expect(await setHidden(db, leader, id, true)).toEqual({ ok: false });
	});
});

describe('read markers', () => {
	it('only move forward and never past the newest message', async () => {
		const a = await open(member, 'shoot', 'sh1');
		const ids: number[] = [];
		for (const w of ['a', 'b', 'c']) {
			const r = await postMessage(
				db,
				member,
				a,
				w,
				new Date(Date.UTC(2026, 11, 4, 10, ids.length))
			);
			if (r.ok) ids.push(r.id);
		}
		const b = await open(other, 'shoot', 'sh1');
		const marker = async () =>
			(
				await db
					.prepare(`SELECT last_id FROM chat_reads WHERE person = 'Pat'`)
					.first<{ last_id: number }>()
			)?.last_id;
		await markRead(db, other, b, ids[1]);
		expect(await marker()).toBe(ids[1]);
		await markRead(db, other, b, ids[0]);
		expect(await marker()).toBe(ids[1]);
		await markRead(db, other, b, 9999);
		expect(await marker()).toBe(ids[2]);
		expect((await readMessages(db, other, b)).unread).toBe(0);
	});
});

describe('room kinds plug in through accessForRoom', () => {
	it('opens a thread by its room id, and a team room by the team, never a made-up id', async () => {
		const a = await open(member, 'shoot', 'sh1');
		await postMessage(db, member, a, 'hi');
		expect((await accessForRoom(db, member, 'thread:shoot:sh1')).ok).toBe(true);
		expect(await accessForRoom(db, avOnly, 'thread:shoot:sh1')).toMatchObject({ ok: false });
		db.raw
			.prepare(
				`INSERT INTO chat_rooms (id, kind, title, created_at) VALUES ('team:av', 'team', 'AV', 'x')`
			)
			.run();
		expect((await accessForRoom(db, leader, 'team:av')).ok).toBe(true);
		expect(await accessForRoom(db, member, 'team:av')).toEqual({ ok: false, reason: 'forbidden' });
		expect(await accessForRoom(db, leader, 'team:choir')).toEqual({ ok: false, reason: 'missing' });
		expect(await accessForRoom(db, leader, 'room:nothere1')).toEqual({
			ok: false,
			reason: 'missing'
		});
	});
});

describe('the socket carries a counter and a ticket, never words or names', () => {
	it('builds the nudge from a room and a number only', () => {
		expect(
			chatNudge({ room: 'thread:shoot:sh1', rev: 7, body: 'hello', who: 'Sam', names: ['Sam'] })
		).toBe('{"type":"chat","room":"thread:shoot:sh1","rev":7}');
		for (const bad of [
			null,
			{},
			{ room: 'a b', rev: 1 },
			{ room: 'x', rev: -1 },
			{ room: 'x', rev: 1.5 }
		])
			expect(chatNudge(bad)).toBeNull();
	});

	it('signs a ticket for one room and checks it', async () => {
		const t = await signChatTicket('secret-1', 'thread:shoot:sh1', 1_000_000);
		expect(await verifyChatTicket('secret-1', t, 1_000_500)).toEqual({
			ok: true,
			room: 'thread:shoot:sh1'
		});
		// Wrong secret, a changed room, an old ticket, no secret and rubbish all fail the same way.
		expect(await verifyChatTicket('secret-2', t, 1_000_500)).toEqual({ ok: false });
		const [body, sig] = t.split('.');
		const forged = btoa(JSON.stringify([1, 'thread:shoot:other', 2000])).replace(/=+$/, '');
		expect(await verifyChatTicket('secret-1', `${forged}.${sig}`, 1_000_500)).toEqual({
			ok: false
		});
		expect(await verifyChatTicket('secret-1', t, 1_000_000 + 121_000)).toEqual({ ok: false });
		expect(await verifyChatTicket(undefined, t)).toEqual({ ok: false });
		expect(await verifyChatTicket('secret-1', `${body}.`, 1_000_500)).toEqual({ ok: false });
		expect(await verifyChatTicket('secret-1', 'not a ticket')).toEqual({ ok: false });
	});

	it('names no person in the ticket and mints none without the secret', async () => {
		const t = await chatTicket({ NOTIFY_SECRET: 's' }, 'thread:event:e1');
		const payload = atob((t as string).split('.')[0].replace(/-/g, '+').replace(/_/g, '/'));
		expect(payload).toMatch(/^\[1,"thread:event:e1",\d+\]$/);
		expect(await chatTicket({}, 'thread:event:e1')).toBeNull();
	});
});

describe('only server/chat.ts, chat-notify.ts and chat-hub.ts touch the chat tables', () => {
	it('keeps every other source file away from them', () => {
		const hits: string[] = [];
		const walk = (dir: string) => {
			for (const n of readdirSync(dir)) {
				const p = join(dir, n);
				if (statSync(p).isDirectory()) {
					if (n !== 'node_modules') walk(p);
				} else if (
					/\.(ts|svelte)$/.test(n) &&
					!n.endsWith('.spec.ts') &&
					!/src\/lib\/server\/chat(-notify|-hub)?\.ts$/.test(p.replace(/\\/g, '/')) &&
					/\bchat_(rooms|messages|reactions|reads|reports|emoji|gifs|mentions|emoji_recent|pictures|files|previews|message_previews|polls|poll_options|poll_votes|cards|card_answers|transcript_days|hub_lines|line_kinds|welcome_seen|forum|room_rules|bookmarks|hooks|hook_uses|workflows|scheduled|reminders|edits|meet|meet_pairs|canvases|canvas_revisions)\b/.test(
						readFileSync(p, 'utf8')
					)
				)
					hits.push(p);
			}
		};
		walk('src');
		// The backup list names tables generically and does not match; anything else is a leak.
		expect(hits).toEqual([]);
	}, 30_000);
});
