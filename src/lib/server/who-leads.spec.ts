// Who leads each team, as each kind of person may hear it, and how each may write to them
// (who-leads.ts, docs/DESIGN.md "Who can"). Nothing here may name somebody a reader could not
// already see leading. Real migrations; placeholder people.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { setTeamNames } from '#lib/team-names.js';
import {
	accessForRoom,
	leaderDoor,
	leaveDm,
	openDm,
	postMessage,
	type ChatViewer,
	type OkAccess
} from './chat';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { markMinor } from './minors';
import { addTeamMember } from './team-members';
import { instrumentD1, withTiming } from './timing';
import { LEAD_TABLES, leadersToWrite, whoLeads } from './who-leads';

const env: Record<string, unknown> = { DB: null, BETTER_AUTH_SECRET: 'spec' };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env,
	ctx: { waitUntil: () => {} }
};
const dm = await import('../../routes/(team)/my/chat/dm/+page.server');

let db: ReturnType<typeof memoryD1>;
const ADMIN = 'jordan@example.com';
const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam', ['volunteer', 'av:member']);
const morgan = v('Morgan', ['coordinator']);
const casey = v('Casey Fox', ['volunteer', 'creative:lead']);
const pat = v('Pat', ['volunteer', 'youth:lead']);
const jordan = v('Jordan', ['admin']);

const settings = (over: Partial<HubSettings> = {}) =>
	saveHubSettings(
		db,
		{ ...HUB_SETTINGS_DEFAULTS, teamChat: true, chatDirect: true, youthAccount: true, ...over },
		'test',
		'Jordan'
	);
function person(rota: string, over: { status?: string; email?: string } = {}) {
	const email = over.email ?? `${rota.split(' ')[0].toLowerCase()}@example.com`;
	const status = over.status ?? 'On rota';
	db.raw
		.prepare(`INSERT INTO people (rota, sort, status, email) VALUES (?, 1, ?, ?)`)
		.run(rota, status, email);
	db.raw
		.prepare(
			`INSERT INTO av_people (rota, full, status, email, guardian, changed_at, changed_by)
			 VALUES (?, ?, ?, ?, '', '2026-11-01T00:00:00Z', 'test')`
		)
		.run(rota, rota, status, email);
}
const lead = async (subject: string, team: string, name?: string) => {
	const kind = subject.includes('@') ? 'email' : 'rota';
	const r = await addTeamMember(db, { subject, kind, team, level: 'lead', name }, 'Jordan');
	if (!r.ok) throw new Error(r.reason);
};
const told = async (who: ChatViewer) => (await whoLeads(db, who, ADMIN)).names;

beforeEach(async () => {
	setTeamNames([]);
	db = memoryD1();
	env.DB = db;
	env.ADMIN_EMAILS = ADMIN;
	await settings();
	for (const n of ['Sam', 'Morgan', 'Lee', 'Casey Fox', 'Casey Hill', 'Pat', 'Jordan']) person(n);
	db.raw
		.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('setup', ?)`)
		.run(JSON.stringify({ coordinators: 'Morgan and Lee' }));
	await lead('Casey Fox', 'creative');
	await lead('Pat', 'youth');
	await lead('riley@example.com', 'worship', 'Riley Stone');
});

describe('who is named to whom', () => {
	it('a volunteer hears the teams the directory tags, never Youth or an admin', async () => {
		expect(await told(sam)).toEqual({
			av: ['Morgan', 'Lee'],
			creative: ['Casey'],
			worship: ['Riley']
		});
	});

	it('somebody without the directory hears only the AV leaders, who are on the public site', async () => {
		expect(await told(v('guest:1', ['guest', 'viewer']))).toEqual({ av: ['Morgan', 'Lee'] });
		expect(await told(v('Sam', ['volunteer', 'av:member', 'acting']))).toEqual({
			av: ['Morgan', 'Lee']
		});
	});

	it('whoever leads a team also hears who the admin is', async () => {
		for (const who of [morgan, casey, pat]) {
			const names = await told(who);
			expect(names.admin).toEqual(['Jordan']);
			expect(names.youth).toBeUndefined();
		}
	});

	it('two leaders with one first name are told apart, and one person is named once', async () => {
		await lead('Casey Hill', 'creative');
		await lead('casey@example.com', 'creative', 'Casey Fox');
		expect((await told(sam)).creative).toEqual(['Casey Hill', 'Casey Fox']);
	});

	it('somebody taken off the Roster is no longer named', async () => {
		await lead('Casey Hill', 'creative');
		db.raw.prepare(`DELETE FROM people WHERE rota = 'Casey Hill'`).run();
		expect((await told(sam)).creative).toEqual(['Casey']);
	});

	it('an error names nobody and never breaks the page', async () => {
		const broken = { prepare: () => ({ all: () => Promise.reject(new Error('down')) }) };
		const r = await whoLeads(broken as unknown as D1Database, sam, ADMIN);
		expect(r).toEqual({ names: {}, write: null, direct: [] });
	});
});

describe('how they may write', () => {
	it('a volunteer asks all the leaders, a leader writes to the team itself', async () => {
		expect((await whoLeads(db, sam, ADMIN)).write).toBe('ask');
		// The Youth lead is no chat leader, so theirs is the shared conversation too.
		expect((await whoLeads(db, pat, ADMIN)).write).toBe('ask');
		const m = await whoLeads(db, morgan, ADMIN);
		expect(m.write).toBe('direct');
		// Riley is off the Roster, so Chat has no direct message for them: no button is offered.
		expect([...m.direct].sort()).toEqual(['admin', 'av', 'creative']);
	});

	it('never offers what chat would refuse', async () => {
		await markMinor(db, 'Sam', '2030-01', 'Jordan');
		await settings({ chatMinors: false });
		expect(await leaderDoor(db, sam)).toBeNull();
		await settings({ chatMinors: true });
		expect(await leaderDoor(db, sam)).toBe('ask');
		await settings({ chatDirect: false });
		expect(await leaderDoor(db, morgan)).toBeNull();
		await settings({ teamChat: false });
		expect(await leaderDoor(db, pat)).toBeNull();
		expect(await leaderDoor(db, v('Sam', ['volunteer', 'acting']))).toBeNull();
	});

	it('writes only to leaders this person was told about, never to themself', async () => {
		expect(await leadersToWrite(db, morgan, 'creative', ADMIN)).toEqual(['Casey Fox']);
		expect(await leadersToWrite(db, morgan, 'av', ADMIN)).toEqual(['Lee']);
		expect(await leadersToWrite(db, morgan, 'youth', ADMIN)).toEqual([]);
		expect(await leadersToWrite(db, morgan, 'worship', ADMIN)).toEqual([]);
		expect(await leadersToWrite(db, morgan, 'nothing', ADMIN)).toEqual([]);
	});

	it('posts a leader’s note to the other team’s leaders, in one conversation however often', async () => {
		const send = async (who: ChatViewer, role: string, team: string, body: string) => {
			try {
				const r = await dm.actions.lead({
					locals: { user: { id: who.key }, rota: who.rota, role, roles: who.roles },
					url: new URL('https://hub.example/my/chat/dm'),
					request: new Request('https://hub.example/my/chat/dm?/lead', {
						method: 'POST',
						body: new URLSearchParams({ team, body })
					})
				} as never);
				return (r as { status: number }).status;
			} catch (e) {
				return (e as { location?: string }).location ?? String((e as { status: number }).status);
			}
		};
		const first = await send(casey, 'volunteer', 'av', 'About Camera:\nCan we swap?');
		expect(first).toMatch(/^\/my\/chat\/r\/dm/);
		expect(await send(casey, 'volunteer', 'av', 'Thank you')).toBe(first);
		const room = decodeURIComponent(String(first).split('/').at(-1)!);
		const words = db.raw.prepare(`SELECT body FROM chat_messages WHERE room_id = ?`).all(room);
		expect(words).toHaveLength(2);
		expect((await accessForRoom(db, v('Lee', ['coordinator']), room)).ok).toBe(true);
		expect((await accessForRoom(db, sam, room)).ok).toBe(false);
		expect(await send(casey, 'volunteer', 'av', '  ')).toBe(400);
		expect(await send(casey, 'volunteer', 'youth', 'Hello')).toBe(400);
	});
});

describe('a group of the same people', () => {
	it('is opened again only when asked, and only while everybody is still in it', async () => {
		const open = async (who: ChatViewer, people: string[], reuse = true) => {
			const r = await openDm(db, who, people, ADMIN, new Date(), { reuse });
			if (!r.ok) throw new Error(r.message);
			return r.id;
		};
		const one = await open(casey, ['Morgan', 'Lee']);
		expect(await open(casey, ['Lee', 'Morgan'])).toBe(one);
		expect(await open(casey, ['Morgan', 'Lee', 'Sam'])).not.toBe(one);
		expect(await open(casey, ['Morgan', 'Sam'])).not.toBe(one);
		expect(await open(casey, ['Morgan', 'Lee'], false)).not.toBe(one);
		const latest = await open(casey, ['Morgan', 'Lee']);
		const a = await accessForRoom(db, casey, latest);
		await postMessage(db, casey, a as OkAccess, 'Hello', new Date(), { adminEmails: ADMIN });
		await leaveDm(db, v('Lee', ['coordinator']), latest);
		expect(await open(casey, ['Morgan', 'Lee'])).not.toBe(latest);
	});
});

it('is kept until a leader changes, and names every table it reads', async () => {
	const sql: string[] = [];
	class Binding {
		prepare(q: string) {
			sql.push(q);
			return db.prepare(q);
		}
		batch(s: D1PreparedStatement[]) {
			return db.batch(s);
		}
	}
	const bound = new Binding() as unknown as D1Database;
	instrumentD1(bound);
	const ask = () => withTiming(async () => (await whoLeads(bound, sam, ADMIN)).names);
	expect((await ask()).creative).toEqual(['Casey']);
	const read = new Set(sql.flatMap((q) => [...q.matchAll(/\bFROM\s+(\w+)/gi)].map((m) => m[1])));
	for (const t of LEAD_TABLES) expect(read.has(t), t).toBe(true);
	// Who may use chat is asked afresh (leaderDoor), and the counters are the check itself.
	for (const t of ['data_version', 'documents', 'minors', 'guardian_links']) read.delete(t);
	expect([...read].filter((t) => !(LEAD_TABLES as readonly string[]).includes(t))).toEqual([]);
	sql.length = 0;
	await ask();
	expect(sql.filter((q) => /role_grants|team_members/.test(q))).toEqual([]);
	await withTiming(() =>
		addTeamMember(
			bound,
			{ subject: 'Lee', kind: 'rota', team: 'creative', level: 'lead' },
			'Jordan'
		)
	);
	expect((await ask()).creative).toContain('Lee');
});
