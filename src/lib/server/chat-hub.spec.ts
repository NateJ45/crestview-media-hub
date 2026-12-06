// Build C (server/chat-hub.ts and the made rooms in server/chat.ts): rooms that make themselves
// open only through accessForRoom and follow their subject's own check; Hub lines post once per
// thing and never while switched off; webhooks check the link before any write and stop at the
// hourly limit; slow mode, edit history, forwarding and the slash commands re-check the person.
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { NO_SHELF } from '#lib/chat.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { hubStripData } from './chat-hub-strip';
import {
	accessForRoom,
	listRooms,
	postMessage,
	readMessages,
	type ChatViewer,
	type OkAccess
} from './chat';
import {
	createHook,
	editHistory,
	editMessage,
	forwardMessage,
	markWelcome,
	postHubLine,
	receiveHook,
	revokeHook,
	runCommand,
	setLineKind,
	setRules,
	welcomeSeen
} from './chat-hub';
import { saveHubSettings } from './hub-settings';

let db: ReturnType<typeof memoryD1>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam Lee', ['volunteer', 'av:member']);
const casey = v('Casey Fox', ['volunteer', 'creative:member']);
const jordan = v('Jordan Bell', ['volunteer', 'coordinator']);
const env = {} as Env;

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Pat');
}
const open = async (who: ChatViewer, room: string) => {
	const a = await accessForRoom(db, who, room);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	return a as OkAccess;
};

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true, chatHubRooms: true });
});

describe('rooms that make themselves', () => {
	it('stay closed while the switch is off', async () => {
		await settings({ teamChat: true, chatHubRooms: false });
		expect((await accessForRoom(db, sam, 'hub:help-desk')).ok).toBe(false);
	});
	it('follow the subject: #gear-and-faults needs gear.read', async () => {
		expect((await accessForRoom(db, sam, 'hub:gear-and-faults')).ok).toBe(true);
		expect((await accessForRoom(db, casey, 'hub:gear-and-faults')).ok).toBe(false);
	});
	it('#announcements is read by all, posted in by leaders', async () => {
		expect((await open(sam, 'hub:announcements')).mayPost).toBe(false);
		expect((await open(jordan, 'hub:announcements')).mayPost).toBe(true);
	});
	it('the rail lists them with a category', async () => {
		const list = await listRooms(db, sam, new Date(), NO_SHELF);
		const help = list?.rooms.find((r) => r.id === 'hub:help-desk');
		expect(help?.category).toBeTruthy();
	});
	// Shelved (SHELVED_ROOMS, 2026-12-06): with the switch on, no made room lists itself, and its
	// door still opens for an old link.
	it('the rail lists none of them while made rooms are shelved', async () => {
		const list = await listRooms(db, sam);
		expect(list?.rooms.some((r) => r.category || ['hub', 'job', 'first'].includes(r.kind))).toBe(
			false
		);
		expect((await accessForRoom(db, sam, 'hub:help-desk')).ok).toBe(true);
	});
	it('the welcome card is read once per person', async () => {
		const a = await open(sam, 'hub:help-desk');
		expect(await welcomeSeen(db, sam, a.roomId)).toBe(false);
		await markWelcome(db, sam, a);
		expect(await welcomeSeen(db, sam, a.roomId)).toBe(true);
		expect(await welcomeSeen(db, casey, a.roomId)).toBe(false);
	});
});

describe('the tool strip, sent with the room', () => {
	it('names its room and carries the welcome until the person has read it', async () => {
		const a = await open(sam, 'hub:help-desk');
		const first = await hubStripData(db, sam, a);
		expect(first.room).toBe(a.roomId);
		expect(first.welcome).toBeTruthy();
		await markWelcome(db, sam, a);
		expect((await hubStripData(db, sam, a)).welcome).toBeNull();
		// Reading it wrote nothing: another person still has theirs.
		expect(
			(await hubStripData(db, jordan, await open(jordan, 'hub:help-desk'))).welcome
		).toBeTruthy();
	});
	it('offers the room tools only to those who look after the room', async () => {
		expect((await hubStripData(db, sam, await open(sam, 'hub:help-desk'))).oversee).toBe(false);
		expect((await hubStripData(db, jordan, await open(jordan, 'hub:help-desk'))).oversee).toBe(
			true
		);
	});
});

describe('Hub lines', () => {
	const line = {
		kind: 'shoot' as const,
		key: 'shoot:s1:new',
		room: 'hub:shoot-board',
		text: 'New shoot on the board: Advent, 2026-12-13.'
	};
	it('post once per thing, as the hub', async () => {
		expect(await postHubLine(db, line, { env })).toBe(1);
		expect(await postHubLine(db, line, { env })).toBe(0);
		const a = await open(jordan, 'hub:shoot-board');
		const msgs = (await readMessages(db, jordan, a)).messages;
		expect(msgs).toHaveLength(1);
		expect(msgs[0].who).toBe('Hub');
		expect(msgs[0].bot).toBeTruthy();
	});
	it('post nothing when the kind or the switch is off', async () => {
		await setLineKind(db, jordan, 'shoot', false);
		expect(await postHubLine(db, line, { env })).toBe(0);
		await setLineKind(db, jordan, 'shoot', true);
		await settings({ teamChat: true, chatHubRooms: false });
		expect(await postHubLine(db, line, { env })).toBe(0);
	});
	it('a volunteer cannot switch a kind', async () => {
		expect(await setLineKind(db, sam, 'shoot', false)).toBe(false);
	});
});

describe('incoming webhooks', () => {
	it('only leaders make one; a wrong token or a revoked link writes nothing', async () => {
		expect((await createHook(db, sam, 'hub:announcements', 'Planner')).ok).toBe(false);
		expect((await createHook(db, jordan, 'hub:prayer', 'Planner')).ok).toBe(false);
		const h = await createHook(db, jordan, 'hub:announcements', 'Planner');
		if (!h.ok) throw new Error(h.message);
		expect(await receiveHook(db, env, h.id, 'f'.repeat(40), { text: 'hi' })).toBe('missing');
		expect(await receiveHook(db, env, h.id, h.token, { text: '' })).toBe('empty');
		expect(await receiveHook(db, env, h.id, h.token, { text: 'The stream is up' })).toBe('ok');
		const a = await open(jordan, 'hub:announcements');
		expect((await readMessages(db, jordan, a)).messages[0].body).toBe('Planner: The stream is up');
		expect(await revokeHook(db, jordan, h.id)).toBe(true);
		expect(await receiveHook(db, env, h.id, h.token, { text: 'again' })).toBe('missing');
	});
	it('stops at the hourly limit', async () => {
		const h = await createHook(db, jordan, 'hub:announcements', 'Planner');
		if (!h.ok) throw new Error(h.message);
		const now = new Date();
		for (let i = 0; i < 30; i++)
			expect(await receiveHook(db, env, h.id, h.token, { text: `line ${i}` }, now)).toBe('ok');
		expect(await receiveHook(db, env, h.id, h.token, { text: 'one more' }, now)).toBe('limit');
	});
	it('two posts racing for the last place cannot both get it', async () => {
		const h = await createHook(db, jordan, 'hub:announcements', 'Planner');
		if (!h.ok) throw new Error(h.message);
		const now = new Date();
		for (let i = 0; i < 29; i++) await receiveHook(db, env, h.id, h.token, { text: `l${i}` }, now);
		const out = await Promise.all([
			receiveHook(db, env, h.id, h.token, { text: 'racer a' }, now),
			receiveHook(db, env, h.id, h.token, { text: 'racer b' }, now),
			receiveHook(db, env, h.id, h.token, { text: 'racer c' }, now)
		]);
		expect(out.filter((o) => o === 'ok')).toHaveLength(1);
		expect(out.filter((o) => o === 'limit')).toHaveLength(2);
		const n = await db
			.prepare(`SELECT COUNT(*) AS n FROM chat_hook_uses WHERE hook_id = ?`)
			.bind(h.id)
			.first<{ n: number }>();
		expect(n?.n).toBe(30);
	});
});

describe('room rules, edits, forwards and commands', () => {
	it('slow mode holds a second message; leaders are exempt', async () => {
		const lead = await open(jordan, 'hub:help-desk');
		expect((await setRules(db, sam, await open(sam, 'hub:help-desk'), { slow: 60 })).ok).toBe(
			false
		);
		expect((await setRules(db, jordan, lead, { slow: 60 })).ok).toBe(true);
		const a = await open(sam, 'hub:help-desk');
		const t = new Date();
		expect((await postMessage(db, sam, a, 'How do I reset the switcher?', t)).ok).toBe(true);
		const again = await postMessage(db, sam, a, 'Anyone?', new Date(t.getTime() + 5000));
		expect(again.ok).toBe(false);
		expect((await postMessage(db, jordan, await open(jordan, 'hub:help-desk'), 'Here', t)).ok).toBe(
			true
		);
	});
	it('a frozen room can be read, not posted in', async () => {
		await setRules(db, jordan, await open(jordan, 'hub:help-desk'), { frozen: true });
		expect((await open(sam, 'hub:help-desk')).mayPost).toBe(false);
	});
	it('edits keep the earlier words for leaders only', async () => {
		const a = await open(sam, 'hub:help-desk');
		const r = await postMessage(db, sam, a, 'Teh mic', new Date());
		if (!r.ok) throw new Error('post');
		expect((await editMessage(db, casey, a, r.id, 'Nope')).ok).toBe(false);
		expect((await editMessage(db, sam, a, r.id, 'The mic')).ok).toBe(true);
		const msgs = (await readMessages(db, sam, a)).messages;
		expect(msgs[0].body).toBe('The mic');
		expect(msgs[0].edited).toBe(true);
		expect(await editHistory(db, a, r.id)).toBe(null);
		const hist = await editHistory(db, await open(jordan, 'hub:help-desk'), r.id);
		expect(hist?.[0].body).toBe('Teh mic');
	});
	it('nothing is forwarded out of #prayer, and only into rooms the person can open', async () => {
		const pr = await open(sam, 'hub:prayer');
		const p = await postMessage(db, sam, pr, 'Please pray for my family', new Date());
		if (!p.ok) throw new Error('post');
		expect((await forwardMessage(db, sam, pr, p.id, 'hub:help-desk', '', undefined)).ok).toBe(
			false
		);
		const help = await open(casey, 'hub:help-desk');
		const m = await postMessage(db, casey, help, 'Lens cap lost', new Date());
		if (!m.ok) throw new Error('post');
		expect(
			(await forwardMessage(db, casey, help, m.id, 'hub:gear-and-faults', '', undefined)).ok
		).toBe(false);
	});
	it('commands answer the asker and re-check the capability', async () => {
		const a = await open(casey, 'hub:help-desk');
		expect((await runCommand(db, casey, a, '/help'))?.words).toBeTruthy();
		const gear = await runCommand(db, casey, a, '/gear tripod');
		expect(gear?.words).toMatch(/not something you can/i);
		expect(await runCommand(db, casey, a, 'not a command')).toBe(null);
	});
});
