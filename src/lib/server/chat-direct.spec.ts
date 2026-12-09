// Team chat: direct messages and presence (docs/CHAT-PLAN.md "DMs and presence choices"). DMs are
// adults only whatever chatMinors says, private from leaders (never in oversight, the report queue
// beyond a reported message, or their search), a 1:1 is never made twice, a group holds ten at most;
// presence is online, idle or offline, Invisible shows as offline, and no time ever leaves the
// server. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { MAX_DM_PEOPLE } from '#lib/chat.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	accessForRoom,
	chatSearchTokens,
	heartbeat,
	leaveDm,
	listRooms,
	openDm,
	oversight,
	postMessage,
	presenceFor,
	renameDm,
	renameRoom,
	reportMessage,
	reportsForQueue,
	setInvisible,
	setRoomTopic,
	settleReport,
	type ChatViewer,
	type OkAccess
} from './chat';
import { saveHubSettings } from './hub-settings';
import { markMinor } from './minors';

let db: ReturnType<typeof memoryD1>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam Lee', ['volunteer', 'av:member']);
const pat = v('Pat Kim', ['volunteer', 'av:member']);
const casey = v('Casey Fox', ['volunteer', 'creative:member']);
const jordan = v('Jordan Bell', ['volunteer', 'coordinator']);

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

const opened = async (who: ChatViewer, targets: string[]) => {
	const r = await openDm(db, who, targets, '');
	if (!r.ok) throw new Error(r.message);
	return r.id;
};

const post = async (who: ChatViewer, room: string, body: string, at = new Date()) => {
	const a = await accessForRoom(db, who, room);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	const r = await postMessage(db, who, a as OkAccess, body, at, { adminEmails: '' });
	if (!r.ok) throw new Error(r.reason);
	return r.id;
};

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true, chatDirect: true });
	for (const p of ['Sam Lee', 'Pat Kim', 'Casey Fox', 'Jordan Bell']) person(p);
});

describe('opening a direct message', () => {
	it('is refused while chatDirect is off, and the list has no DMs at all', async () => {
		await settings({ teamChat: true, chatDirect: false });
		expect(await openDm(db, sam, ['Pat Kim'], '')).toEqual({
			ok: false,
			message: 'That is not available now.'
		});
		expect((await listRooms(db, sam))?.dms).toBeNull();
	});

	it('reuses the one 1:1 between the same two people, whoever opens it', async () => {
		const a = await opened(sam, ['Pat Kim']);
		const b = await opened(pat, ['Sam Lee']);
		expect(b).toBe(a);
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM chat_rooms WHERE kind = 'dm'`).get()).toEqual({
			n: 1
		});
	});

	it('refuses someone not on the Roster and holds a group to ten people', async () => {
		expect((await openDm(db, sam, ['Nobody Here'], '')).ok).toBe(false);
		const many = Array.from({ length: MAX_DM_PEOPLE }, (_, i) => `Alex ${i}`);
		many.forEach(person);
		expect((await openDm(db, sam, many.slice(0, MAX_DM_PEOPLE - 1), '')).ok).toBe(true);
		expect((await openDm(db, sam, many, '')).ok).toBe(false);
	});

	it('never includes someone under 18, whatever chatMinors says, with the same words', async () => {
		await settings({ teamChat: true, chatDirect: true, chatMinors: true });
		expect((await markMinor(db, 'Pat Kim', '2031-04', 'Jordan Bell')).ok).toBe(true);
		const r = await openDm(db, sam, ['Pat Kim'], '');
		expect(r).toEqual({ ok: false, message: 'That is not available now.' });
		// The young person has no DMs of their own either.
		expect((await listRooms(db, pat))?.dms).toBeNull();
		expect((await openDm(db, pat, ['Sam Lee'], '')).ok).toBe(false);
	});

	it('closes an existing DM to a member who has since been marked under 18', async () => {
		const id = await opened(sam, ['Pat Kim']);
		await settings({ teamChat: true, chatDirect: true, chatMinors: true });
		await markMinor(db, 'Pat Kim', '2031-04', 'Jordan Bell');
		expect((await accessForRoom(db, pat, id)).ok).toBe(false);
		const a = await accessForRoom(db, sam, id);
		expect(a.ok && a.mayPost).toBe(false);
	});
});

describe('private from leaders', () => {
	it('opens only to its members: a leader who is not in it gets the same refusal', async () => {
		const id = await opened(sam, ['Pat Kim']);
		expect((await accessForRoom(db, sam, id)).ok).toBe(true);
		expect((await accessForRoom(db, jordan, id)).ok).toBe(false);
		expect((await accessForRoom(db, casey, id)).ok).toBe(false);
	});

	it('is searchable by its members only, never by a leader or oversight', async () => {
		const id = await opened(sam, ['Pat Kim']);
		await post(sam, id, 'Private words');
		expect(await chatSearchTokens(db, sam)).toContain(`chat:${id}`);
		expect(await chatSearchTokens(db, pat)).toContain(`chat:${id}`);
		expect(await chatSearchTokens(db, jordan)).not.toContain(`chat:${id}`);
		const o = await oversight(db, jordan);
		expect(o?.rooms.some((r) => r.id === id)).toBe(false);
		expect(o?.totals.shown).toBe(0);
	});

	it('keeps a leader who is a member out of it in oversight too', async () => {
		const id = await opened(jordan, ['Sam Lee']);
		await post(sam, id, 'Hello');
		expect(await chatSearchTokens(db, jordan)).toContain(`chat:${id}`);
		expect((await oversight(db, jordan))?.rooms.some((r) => r.id === id)).toBe(false);
	});

	it('shows a reported message to chat.moderate with up to three before it, and can hide it', async () => {
		const id = await opened(sam, ['Pat Kim']);
		const t = Date.now() - 600_000;
		for (let i = 0; i < 4; i++) await post(sam, id, `Earlier ${i}`, new Date(t + i * 90_000));
		const bad = await post(sam, id, 'Unkind words', new Date(t + 400_000));
		expect(await reportsForQueue(db, jordan)).toEqual([]);
		expect((await reportMessage(db, pat, bad, 'Not kind')).ok).toBe(true);
		const [item] = await reportsForQueue(db, jordan);
		expect(item).toMatchObject({ messageId: bad, words: 'Unkind words', href: '', writer: 'Sam' });
		expect(item.before?.map((b) => b.words)).toEqual(['Earlier 1', 'Earlier 2', 'Earlier 3']);
		// A volunteer never sees the queue.
		expect(await reportsForQueue(db, pat)).toEqual([]);
		expect((await settleReport(db, jordan, Number(item.id), 'hide')).ok).toBe(true);
		const row = db.raw.prepare(`SELECT hidden_at FROM chat_messages WHERE id = ?`).get(bad) as {
			hidden_at: string | null;
		};
		expect(row.hidden_at).not.toBeNull();
	});
});

describe('leaving and naming', () => {
	it('leaves the list for the person who left; the others keep it', async () => {
		const id = await opened(sam, ['Pat Kim', 'Casey Fox']);
		expect((await leaveDm(db, pat, id)).ok).toBe(true);
		expect((await listRooms(db, pat))?.dms?.some((d) => d.id === id)).toBe(false);
		expect((await listRooms(db, sam))?.dms?.some((d) => d.id === id)).toBe(true);
		expect((await accessForRoom(db, pat, id)).ok).toBe(false);
	});

	it('names a group from first names until someone renames it; a 1:1 cannot be renamed', async () => {
		const group = await opened(sam, ['Pat Kim', 'Casey Fox']);
		const one = await opened(sam, ['Pat Kim']);
		const before = (await listRooms(db, sam))?.dms?.find((d) => d.id === group);
		expect(before?.label).toMatch(/Pat/);
		expect(before?.label).not.toMatch(/Kim/);
		expect((await renameDm(db, casey, group, 'Lighting crew')).ok).toBe(true);
		expect((await listRooms(db, sam))?.dms?.find((d) => d.id === group)?.label).toBe(
			'Lighting crew'
		);
		expect((await renameDm(db, sam, one, 'Nope')).ok).toBe(false);
	});

	it('shows the newest line as "You: ..." for your own message', async () => {
		const id = await opened(sam, ['Pat Kim']);
		await post(sam, id, 'See you Sunday');
		expect((await listRooms(db, sam))?.dms?.find((d) => d.id === id)?.preview).toBe(
			'You: See you Sunday'
		);
		expect((await listRooms(db, pat))?.dms?.find((d) => d.id === id)?.preview).toBe(
			'Sam: See you Sunday'
		);
	});
});

describe('room topic and name', () => {
	it('lets a leader set a team room topic, never a volunteer', async () => {
		expect((await setRoomTopic(db, sam, 'team:av', 'Sound and screens')).ok).toBe(false);
		expect((await setRoomTopic(db, jordan, 'team:av', 'Sound and screens')).ok).toBe(true);
		const a = await accessForRoom(db, sam, 'team:av');
		expect(a.ok && a.topic).toBe('Sound and screens');
	});

	it('refuses to rename a team room (only custom rooms take a new name)', async () => {
		expect((await renameRoom(db, jordan, 'team:av', 'Other')).ok).toBe(false);
	});
});

describe('presence', () => {
	const t0 = new Date('2026-12-06T15:00:00Z');
	const at = (mins: number) => new Date(t0.getTime() + mins * 60_000);

	it('is online after a beat, idle after ten quiet minutes, offline after three silent ones', async () => {
		await heartbeat(db, sam, true, t0);
		expect((await presenceFor(db, ['Sam Lee'], at(1))).get('Sam Lee')).toBe('online');
		await heartbeat(db, sam, false, at(11));
		expect((await presenceFor(db, ['Sam Lee'], at(11))).get('Sam Lee')).toBe('idle');
		expect((await presenceFor(db, ['Sam Lee'], at(15))).get('Sam Lee')).toBe('offline');
		expect((await presenceFor(db, ['Pat Kim'], at(1))).get('Pat Kim')).toBe('offline');
	});

	it('shows Invisible as offline to everyone, and only a word ever leaves the server', async () => {
		await heartbeat(db, sam, true, t0);
		expect(await setInvisible(db, sam, true)).toBe(true);
		const out = await presenceFor(db, ['Sam Lee'], at(1));
		expect(out.get('Sam Lee')).toBe('offline');
		expect([...out.values()].every((s) => ['online', 'idle', 'offline'].includes(s))).toBe(true);
	});

	it('takes no beat while chat is closed to the person', async () => {
		await settings({ teamChat: false });
		expect(await heartbeat(db, sam, true, t0)).toBe(false);
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM chat_presence`).get()).toEqual({ n: 0 });
	});
});
