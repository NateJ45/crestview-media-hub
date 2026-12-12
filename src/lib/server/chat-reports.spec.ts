// Team chat, step 4: reports, the leaders' queue rows, the oversight view and who may find a
// message in search (docs/CHAT-PLAN.md "Step 4 choices"). A report is one guarded insert under a
// rolling daily limit, never the writer's own, seen by leaders only; one decision closes every
// open report on a message; audit rows hold ids only; the oversight view counts and never names;
// and the rooms search admits are exactly the rooms accessForRoom opens. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { MAX_REPORTS_PER_DAY, cleanReason, snippetOf } from '#lib/chat.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	accessForRoom,
	chatIndexRows,
	chatSearchTokens,
	createRoom,
	oversight,
	postMessage,
	reportMessage,
	reportsForQueue,
	searchableRooms,
	settleReport,
	takeDown,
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

const open = async (who: ChatViewer, room: string) => {
	const a = await accessForRoom(db, who, room);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	return a as OkAccess;
};

const post = async (who: ChatViewer, room: string, body: string, at = new Date()) => {
	const r = await postMessage(db, who, await open(who, room), body, at, {
		adminEmails: ''
	});
	if (!r.ok) throw new Error(r.reason);
	return r.id;
};

const audits = () =>
	db.raw.prepare(`SELECT action, detail FROM audit WHERE action LIKE 'chat.report%'`).all() as {
		action: string;
		detail: string;
	}[];

function person(rota: string, email: string) {
	db.raw
		.prepare(`INSERT INTO people (rota, sort, status, email) VALUES (?, 1, 'On rota', ?)`)
		.run(rota, email);
}

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true });
});

describe('report words', () => {
	it('cleans a reason and cuts it short', () => {
		expect(cleanReason('  rude \u0000 words\n\nhere ')).toBe('rude words here');
		expect(cleanReason(undefined)).toBe('');
		expect(cleanReason('x'.repeat(400))).toHaveLength(300);
	});

	it('makes a snippet without GIF codes or emoji codes, keeping times', () => {
		expect(snippetOf('Meet at 9:30: bring :smile: [gif:abc_1]')).toBe('Meet at 9:30: bring GIF');
		expect(snippetOf('a'.repeat(200), 20)).toHaveLength(20);
	});
});

describe('reporting a message', () => {
	it('stores a report from a reader, never the writer, and calls a repeat "already"', async () => {
		const id = await post(sam, 'team:av', 'Something unkind');
		expect(await reportMessage(db, sam, id, 'mine')).toEqual({ ok: false, reason: 'own' });
		expect(await reportMessage(db, pat, id, 'Not kind')).toEqual({ ok: true, already: false });
		expect(await reportMessage(db, pat, id, 'Again')).toEqual({ ok: true, already: true });
		// Someone who cannot read the room learns nothing: the same answer as a missing message.
		expect(await reportMessage(db, casey, id, '')).toEqual({ ok: false, reason: 'gone' });
		expect(await reportMessage(db, pat, 99999, '')).toEqual({ ok: false, reason: 'gone' });
	});

	it('refuses while chat is off, and for a taken-down message', async () => {
		const id = await post(sam, 'team:av', 'Gone soon');
		await takeDown(db, sam, id);
		expect(await reportMessage(db, pat, id, '')).toEqual({ ok: false, reason: 'gone' });
		const id2 = await post(sam, 'team:av', 'Still here');
		await settings({ teamChat: false });
		expect(await reportMessage(db, pat, id2, '')).toEqual({ ok: false, reason: 'gone' });
	});

	it('holds the rolling daily limit in the one guarded insert', async () => {
		const ids: number[] = [];
		// Spread over time so the writer's own per-minute limit never refuses a post.
		for (let i = 0; i <= MAX_REPORTS_PER_DAY; i++)
			ids.push(await post(sam, 'team:av', `m${i}`, new Date(Date.now() - (20 - i) * 120_000)));
		const now = new Date();
		for (let i = 0; i < MAX_REPORTS_PER_DAY; i++)
			expect((await reportMessage(db, pat, ids[i], '', now)).ok).toBe(true);
		expect(await reportMessage(db, pat, ids[MAX_REPORTS_PER_DAY], '', now)).toEqual({
			ok: false,
			reason: 'limit'
		});
		const tomorrow = new Date(now.getTime() + 25 * 3600_000);
		expect((await reportMessage(db, pat, ids[MAX_REPORTS_PER_DAY], '', tomorrow)).ok).toBe(true);
	});

	it('writes audit rows with ids only, never a name or the words', async () => {
		const id = await post(sam, 'team:av', 'Unkind words here');
		await reportMessage(db, pat, id, 'Hurtful reason');
		const rows = audits();
		expect(rows).toHaveLength(1);
		expect(rows[0].detail).not.toMatch(/Unkind|Hurtful|Sam|Pat/);
		expect(Object.keys(JSON.parse(rows[0].detail)).sort()).toEqual(['message', 'report', 'room']);
	});
});

describe('the leaders queue', () => {
	it('shows open reports to chat.moderate only, with the reporter for leaders', async () => {
		const id = await post(sam, 'team:av', 'Unkind');
		await reportMessage(db, pat, id, 'Not kind');
		expect(await reportsForQueue(db, pat)).toEqual([]);
		const rows = await reportsForQueue(db, jordan);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			messageId: id,
			from: 'Pat',
			reason: 'Not kind',
			words: 'Unkind',
			state: 'shown'
		});
		await settings({ teamChat: false });
		expect(await reportsForQueue(db, jordan)).toEqual([]);
	});

	it('Hide closes every open report on the message; Keep closes without hiding', async () => {
		const id = await post(sam, 'team:av', 'Unkind');
		await reportMessage(db, pat, id, 'one');
		await reportMessage(db, jordan, id, 'two');
		const [first] = await reportsForQueue(db, jordan);
		expect(await settleReport(db, pat, Number(first.id), 'hide')).toEqual({ ok: false });
		const r = await settleReport(db, jordan, Number(first.id), 'hide');
		expect(r.ok).toBe(true);
		expect(await reportsForQueue(db, jordan)).toEqual([]);
		expect(await settleReport(db, jordan, Number(first.id), 'keep')).toEqual({ ok: false });
		const hidden = db.raw.prepare(`SELECT hidden_at FROM chat_messages WHERE id = ?`).get(id) as {
			hidden_at: string | null;
		};
		expect(hidden.hidden_at).not.toBeNull();

		const id2 = await post(sam, 'team:av', 'Fine really');
		await reportMessage(db, pat, id2, '');
		const [second] = await reportsForQueue(db, jordan);
		expect((await settleReport(db, jordan, Number(second.id), 'keep')).ok).toBe(true);
		const kept = db.raw.prepare(`SELECT hidden_at FROM chat_messages WHERE id = ?`).get(id2) as {
			hidden_at: string | null;
		};
		expect(kept.hidden_at).toBeNull();
		const outcomes = db.raw
			.prepare(`SELECT outcome FROM chat_reports ORDER BY id`)
			.all()
			.map((x) => (x as { outcome: string }).outcome);
		expect(outcomes).toEqual(['hide', 'hide', 'keep']);
		for (const a of audits()) expect(a.detail).not.toMatch(/Sam|Pat|Jordan|Unkind/);
	});
});

describe('the oversight view', () => {
	it('is chat.oversee only and null while chat is off', async () => {
		expect(await oversight(db, sam)).toBeNull();
		expect(await oversight(db, jordan)).not.toBeNull();
		await settings({ teamChat: false });
		expect(await oversight(db, jordan)).toBeNull();
	});

	it('counts per room, never per person, and keeps the record of what came down', async () => {
		const a = await post(sam, 'team:av', 'One');
		await post(pat, 'team:av', 'Two');
		const c = await post(sam, 'team:av', 'Three');
		await takeDown(db, sam, a);
		await reportMessage(db, pat, c, '');
		const [rep] = await reportsForQueue(db, jordan);
		await settleReport(db, jordan, Number(rep.id), 'hide');
		const o = (await oversight(db, jordan))!;
		const av = o.rooms.find((r) => r.id === 'team:av')!;
		expect(av).toMatchObject({ shown: 1, down: 1, hidden: 1, reports: 0, young: false });
		expect(o.rooms.some((r) => r.id === 'leaders')).toBe(true);
		expect(o.record.map((r) => [r.words, r.state])).toEqual([
			['Three', 'hidden'],
			['One', 'down']
		]);
		expect(JSON.stringify(o)).not.toMatch(/Sam|Pat/);
	});

	it('flags a room a young person could read, only while chatMinors is on, never the Leaders room', async () => {
		await post(sam, 'team:av', 'Hello');
		person('Pat Kim', 'pat@example.test');
		expect((await markMinor(db, 'Pat Kim', '2029-01', 'Jordan')).ok).toBe(true);
		let o = (await oversight(db, jordan))!;
		expect(o.rooms.every((r) => !r.young)).toBe(true);
		await settings({ teamChat: true, chatMinors: true });
		o = (await oversight(db, jordan))!;
		expect(o.rooms.find((r) => r.id === 'team:av')?.young).toBe(true);
		expect(o.rooms.find((r) => r.id === 'leaders')?.young).toBe(false);
		expect(JSON.stringify(o)).not.toContain('Pat');
	});
});

describe('search follows accessForRoom exactly', () => {
	const people = [sam, pat, casey, jordan];

	it('admits the same rooms, for every person', async () => {
		const lead = v('Robin Ash', ['volunteer', 'creative:member', 'creative:lead']);
		const custom = await createRoom(db, lead, { team: 'creative', title: 'Edit night' });
		if (!custom.ok) throw new Error('room');
		await post(sam, 'team:av', 'av words');
		await post(casey, 'team:creative', 'creative words');
		await post(jordan, 'leaders', 'leaders words');
		await post(lead, custom.id, 'edit words');
		const rooms = ['team:av', 'team:creative', 'leaders', custom.id];
		for (const who of [...people, lead]) {
			const opens: string[] = [];
			for (const r of rooms) if ((await accessForRoom(db, who, r)).ok) opens.push(r);
			expect((await searchableRooms(db, who)).sort(), who.key).toEqual(opens.sort());
			expect((await chatSearchTokens(db, who)).sort(), who.key).toEqual(
				['chat:on', ...opens.map((r) => `chat:${r}`)].sort()
			);
		}
	});

	it('gives no tokens while chat is off or to a young person while chatMinors is off', async () => {
		await post(sam, 'team:av', 'words');
		person('Sam Lee', 'sam@example.test');
		expect((await markMinor(db, 'Sam Lee', '2029-01', 'Jordan')).ok).toBe(true);
		expect(await chatSearchTokens(db, sam)).toEqual([]);
		expect((await chatSearchTokens(db, pat)).length).toBeGreaterThan(0);
		await settings({ teamChat: false });
		expect(await chatSearchTokens(db, pat)).toEqual([]);
		expect(await chatIndexRows(db)).toEqual([]);
	});

	it('indexes shown messages only', async () => {
		const a = await post(sam, 'team:av', 'keep me');
		const b = await post(sam, 'team:av', 'take me down');
		await takeDown(db, sam, b);
		const rows = await chatIndexRows(db);
		expect(rows.map((r) => r.id)).toEqual([a]);
		expect(rows[0]).toMatchObject({ room: 'team:av', title: 'AV team' });
	});
});
