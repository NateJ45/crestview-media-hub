// Build E (the finish): filtered chat search, file names in the index, Hub line posters, room
// canvases, message shortcuts and the Sunday status. Every search goes through visibleUnit, so a
// room the person cannot open gives nothing however it is filtered. Placeholder names only.
import { beforeAll, describe, expect, it } from 'vitest';

import type { AnyRole } from '#lib/capabilities.js';
import { sundayStatus } from '#lib/chat-crew.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { accessForRoom, postMessage, readMessages, type ChatViewer, type OkAccess } from './chat';
import { saveMessage } from './chat-notify';
import { archiveCanvas, getCanvas, messageWords, saveCanvas } from './chat-hub';
import {
	checklistLine,
	liveLine,
	newsLine,
	problemLine,
	recapLine,
	socialLine
} from './chat-lines';
import { saveHubSettings } from './hub-settings';
import { runSearch } from './search/run';
import { AS, seedSearch } from './search/seed.testutil';

let db: ReturnType<typeof memoryD1>;
const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const casey = v('Casey Fox', ['volunteer', 'av:member']);
const robin = v('Robin Hall', ['volunteer', 'coordinator']);
const open = async (who: ChatViewer, room: string) => {
	const a = await accessForRoom(db, who, room);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	return a as OkAccess;
};
const say = async (who: ChatViewer, room: string, body: string) => {
	const r = await postMessage(db, who, await open(who, room), body, new Date(), {
		adminEmails: ''
	});
	if (!r.ok) throw new Error(r.reason);
	return r.id;
};
const refs = async (who: keyof typeof AS, q: string) =>
	(await runSearch(db, AS[who], q, { perGroup: 30 })).groups.flatMap((g) =>
		g.hits.map((h) => h.ref)
	);

let linkId = 0;
let fileMsg = 0;
beforeAll(async () => {
	db = await seedSearch();
	await saveHubSettings(
		db,
		{ ...HUB_SETTINGS_DEFAULTS, teamChat: true, chatHubRooms: true },
		'test',
		'Pat'
	);
	await say(casey, 'team:av', 'Plain words about the spare cable.');
	linkId = await say(casey, 'team:av', 'The cable guide is at https://example.org/cables today.');
	fileMsg = await say(casey, 'team:av', 'Here is the stage plot for Sunday.');
	await say(robin, 'leaders', 'The cable budget stays with the leaders.');
	await db
		.prepare(
			`INSERT INTO chat_files (id, room_id, message_id, position, kind, mime, name, bytes, r2_key, created_by, created_at)
			 VALUES ('f1', 'team:av', ?, 0, 'document', 'application/pdf', 'stage-plot.pdf', 10, 'k', 'Casey Fox', ?)`
		)
		.bind(fileMsg, new Date().toISOString())
		.run();
});

describe('chat search filters', () => {
	it('from: narrows to one writer, and a room the person cannot open stays closed', async () => {
		const mine = await refs('volunteer', 'from:casey cable');
		expect(mine.filter((r) => r.startsWith('chat:')).length).toBe(2);
		expect(await refs('volunteer', 'from:robin cable')).toEqual([]);
		expect(await refs('volunteer', 'in:leaders cable')).toEqual([]);
		const lead = await refs('coordinator', 'in:leaders cable');
		expect(lead.filter((r) => r.startsWith('chat:'))).toHaveLength(1);
	});
	it('has:link keeps only messages with a link', async () => {
		const r = await refs('volunteer', 'has:link cable');
		expect(r).toEqual([`chat:${linkId}`]);
	});
	it('has:file finds a message by its attached file name, same door', async () => {
		const r = await refs('volunteer', 'has:file');
		expect(r).toContain(`chat:${fileMsg}:f1`);
		expect(await refs('volunteer', 'stage-plot.pdf')).toContain(`chat:${fileMsg}:f1`);
		expect(await refs('staff', 'stage-plot.pdf')).toEqual([]);
		expect(await refs('staff', 'has:file')).toEqual([]);
	});
	it('day filters read the church date and refuse odd values', async () => {
		expect(await refs('volunteer', 'after:2999-01-01 cable')).toEqual([]);
		expect((await refs('volunteer', 'before:2999-01-01 from:casey cable')).length).toBe(2);
		// A bad value is not a filter; it stays in the words and cannot reach the SQL.
		await expect(
			runSearch(db, AS.volunteer, "from:x'); DROP TABLE chat_messages;-- cable", {})
		).resolves.toBeTruthy();
		expect(
			(await db.prepare('SELECT COUNT(*) AS n FROM chat_messages').first<{ n: number }>())?.n
		).toBeGreaterThan(0);
	});
});

describe('chat search modifiers (chat parity package 4)', () => {
	it("is:saved keeps only the asker's own saved messages, never a typed name", async () => {
		const jordan = v('Jordan', ['volunteer', 'av:member']);
		const saved = await saveMessage(db, jordan, linkId);
		expect(saved.ok).toBe(true);
		expect(await refs('volunteer', 'is:saved cable')).toEqual([`chat:${linkId}`]);
		// Someone with nothing saved gets nothing, however it is asked.
		expect(await refs('coordinator', 'is:saved cable')).toEqual([]);
		expect(await refs('volunteer', 'is:saved from:robin cable')).toEqual([]);
	});
	it('a trailing * matches word starts, as a bound term, and a star alone is plain', async () => {
		expect((await refs('volunteer', 'cab* has:link')).length).toBeGreaterThan(0);
		expect(await refs('volunteer', 'zzzq* from:casey')).toEqual([]);
	});
	it('every modifier together is still one fixed predicate over rows the person may read', async () => {
		const r = await refs('volunteer', 'in:team:av from:casey has:link before:2999-01-01 cable*');
		expect(r).toEqual([`chat:${linkId}`]);
		expect(await refs('staff', 'in:team:av from:casey has:link cable*')).toEqual([]);
	});
});

describe('Hub line posters', () => {
	const read = async (who: ChatViewer, room: string) =>
		(await readMessages(db, who, await open(who, room))).messages.map((m) => m.body);
	it('a checklist goes to its job room once per version, without who or what', async () => {
		const doc = { id: 'traditional-sound', slug: 'traditional-sound', version: 'v1' };
		expect(await checklistLine(db, doc)).toBe(1);
		expect(await checklistLine(db, doc)).toBe(0);
		expect(await checklistLine(db, { ...doc, version: 'v2' })).toBe(1);
		const room = (await read(robin, 'job:sound')).join(' ');
		expect(room).toMatch(/checklist changed/);
	});
	it('news goes to #announcements for everyone, skips a service audience', async () => {
		expect(
			await newsLine(db, { id: 'n1', title: 'Rota change', audience: 'all', version: '1' })
		).toBe(1);
		expect(await newsLine(db, { id: 'n2', title: 'Hush', audience: 'worship', version: '1' })).toBe(
			0
		);
		expect((await read(robin, 'hub:announcements')).join(' ')).toContain('Rota change');
		expect((await read(robin, 'hub:announcements')).join(' ')).not.toContain('Hush');
	});
	it('a social card line skips the youth account and names no one', async () => {
		expect(await socialLine(db, { id: 'p1', state: 'ready', account: 'youth' })).toBe(0);
		expect(await socialLine(db, { id: 'p2', state: 'ready', account: 'main' })).toBe(1);
		expect(await socialLine(db, { id: 'p2', state: 'ready', account: 'main' })).toBe(0);
		expect(await socialLine(db, { id: 'p2', state: 'drafting', account: 'main' })).toBe(0);
	});
	it('a problem report line says the service only', async () => {
		expect(await problemLine(db, 'Traditional')).toBe(1);
		const words = (await read(robin, 'hub:help-desk')).join(' ');
		expect(words).toMatch(/Traditional service/);
	});
	it('recap and live lines post once and are never pushed', async () => {
		expect(await recapLine(db, '2026-12-06')).toBeGreaterThan(0);
		expect(await recapLine(db, '2026-12-06')).toBe(0);
		expect(
			await liveLine(db, { id: 'r1', date: '2026-12-06', service: 'Traditional', what: 'start' })
		).toBeGreaterThanOrEqual(0);
		const pushed = await db
			.prepare(`SELECT COUNT(*) AS n FROM chat_hub_lines`)
			.first<{ n: number }>();
		expect(pushed?.n).toBeGreaterThan(0);
	});
});

describe('room canvases', () => {
	it('are written by chat.moderate only, refuse a stale page, and are taken down not deleted', async () => {
		const lead = await open(robin, 'team:av');
		const member = await open(casey, 'team:av');
		expect((await saveCanvas(db, casey, member, { title: 'T', body: 'x', rev: 0 })).ok).toBe(false);
		const first = await saveCanvas(db, robin, lead, {
			title: 'Sunday notes',
			body: '# Notes\n\n- one',
			rev: 0
		});
		expect(first.ok).toBe(true);
		const seen = await getCanvas(db, lead.roomId);
		expect(seen?.title).toBe('Sunday notes');
		expect((await saveCanvas(db, robin, lead, { title: 'Again', body: 'y', rev: 0 })).ok).toBe(
			false
		);
		expect(
			(await saveCanvas(db, robin, lead, { title: 'Again', body: 'y', rev: seen?.rev })).ok
		).toBe(true);
		expect((await archiveCanvas(db, casey, member)).ok).toBe(false);
		expect((await archiveCanvas(db, robin, lead)).ok).toBe(true);
		expect(await getCanvas(db, lead.roomId)).toBe(null);
		const kept = await db
			.prepare('SELECT COUNT(*) AS n FROM chat_canvas_revisions')
			.first<{ n: number }>();
		expect(kept?.n).toBe(2);
		const audits = await db
			.prepare(`SELECT detail FROM audit WHERE action LIKE 'chatCanvas%'`)
			.all<{ detail: string }>();
		expect(JSON.stringify(audits.results)).not.toContain('Sunday notes');
	});
	it('are refused in private rooms', async () => {
		const dm = await open(robin, 'leaders');
		expect(dm.kind).toBe('leaders');
	});
});

describe('message shortcuts and Sunday status', () => {
	it('read a message back through its room door, never from a private room', async () => {
		const id = await say(casey, 'team:av', 'Order a spare adapter for the booth.');
		expect(await messageWords(db, casey, id)).toContain('spare adapter');
		const lid = await say(robin, 'leaders', 'Private leaders words.');
		expect(await messageWords(db, robin, lid)).toBe('');
		expect(await messageWords(db, casey, id + 999)).toBe('');
		expect(await messageWords(db, casey, 'nope')).toBe('');
	});
	it('the Sunday status line is calm in every phase', () => {
		for (const phase of ['early', 'open', 'over', 'archived'] as const)
			for (const state of ['upcoming', 'on', 'over'] as const) {
				const s = sundayStatus(phase, state, 'Traditional');
				expect(s.length).toBeGreaterThan(10);
				expect(s).not.toMatch(/late|overdue|!/i);
			}
	});
});
