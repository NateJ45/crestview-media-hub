// Roles and access (2026-12-10): the one-row-per-person screen (accessScreen) and its one write
// (setAccess, the page's `?/set`), over the real migrations (node:sqlite). Placeholder names.
import { beforeEach, describe, expect, it } from 'vitest';
import { rolesOf } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { accessScreen, emptyTeams, type AccessRow } from './access-screen';
import { resolveRow, setAccess } from './access-set';
import { listTeamMembers } from './team-members';
import { listGrants } from './role-grants';
import { listLeaders } from './av-access';

const env: { DB: ReturnType<typeof memoryD1>; ADMIN_EMAILS?: string } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const roles = await import('../../routes/(admin)/admin/people/roles/+page.server.js');

let db: ReturnType<typeof memoryD1>;
const person = (rota: string, email: string, status = 'On rota') => {
	db.raw
		.prepare(`INSERT INTO people (rota, full, status, email, sort) VALUES (?, ?, ?, ?, 0)`)
		.run(rota, `${rota} Example`, status, email);
	db.raw
		.prepare(
			`INSERT INTO av_people (rota, full, status, email, guardian, changed_at, changed_by)
			 VALUES (?, ?, ?, ?, ?, '2026-11-01T00:00:00Z', 'test')`
		)
		.run(rota, `${rota} Example`, status, email, '');
};
const admin: App.Locals = {
	user: { id: 'u', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: 'admin',
	roles: rolesOf('admin'),
	shared: false,
	onRota: true
};
const url = new URL('https://hub.example/admin/people/roles');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const act = async (name: 'set' | 'add', o: Record<string, string>): Promise<any> => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.append(k, v);
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return (roles.actions as any)[name]({
		request: new Request('https://hub.example/x', { method: 'POST', body: f }),
		locals: admin,
		url
	});
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = async (): Promise<{ rows: AccessRow[] }> =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(roles.load as any)({ locals: admin, url, depends() {} });
const team = async () =>
	(await listTeamMembers(db)).map((m) => `${m.name ?? m.subject}:${m.team}:${m.level}`);

beforeEach(() => {
	db = memoryD1();
	env.DB = db;
	env.ADMIN_EMAILS = 'pat@example.com';
	person('Pat', 'pat@example.com');
	person('Sam', 'sam@example.com');
	person('Away', 'away@example.com', 'Alumni');
});

describe('the screen: one row per person', () => {
	it('lists everyone who can sign in, marks the admin, and leaves out someone off the rota with nothing', async () => {
		const { rows } = await load();
		expect(rows.map((r) => r.name).sort()).toEqual(['Pat', 'Sam']);
		expect(rows.find((r) => r.name === 'Pat')?.admin).toBe(true);
		expect(rows.find((r) => r.name === 'Sam')?.admin).toBe(false);
	});

	it('an AV leader reads as AV Leader on their row; Leader rows sort first', async () => {
		expect((await act('set', { who: 'rota:sam', field: 'av', value: 'lead' })).ok).toBe(true);
		const { rows } = await load();
		const sam = rows.find((r) => r.name === 'Sam')!;
		expect(sam.teams.av.place).toBe('lead');
		expect(sam.leaderId).toBe((await listLeaders(db))[0].id);
	});

	it('the pure screen: a derived member is a floor, a grant becomes the extra switch', () => {
		const rows = accessScreen({
			people: [],
			leaders: [],
			adminEmailsText: '',
			grants: [
				{
					id: 7,
					subject: 'drew@example.com',
					kind: 'email',
					role: 'viewer',
					name: 'Drew Placeholder',
					grantedBy: 'Pat',
					grantedAt: '2026-12-01T00:00:00Z',
					revokedBy: null,
					revokedAt: null
				}
			],
			teamRows: [
				{
					key: 'email:drew@example.com',
					name: 'Drew Placeholder',
					sub: 'drew@example.com',
					onRoster: false,
					you: false,
					teams: [
						{
							team: 'worship',
							teamLabel: 'Worship',
							level: 'member',
							levelLabel: 'Member',
							derivedFrom: ['From the band rota'],
							stored: null
						}
					]
				}
			],
			signIns: new Map()
		});
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			key: 'email:drew@example.com',
			name: 'Drew Placeholder',
			onRoster: false,
			extras: { viewer: 7 }
		});
		expect(rows[0].teams.worship).toMatchObject({ place: 'member', floor: true });
	});
});

describe('set: each change goes through the existing writer', () => {
	it('moves Sam on Creative from nothing to member to leader and off again, archived', async () => {
		const set = (value: string) => act('set', { who: 'rota:sam', field: 'creative', value });
		expect((await set('member')).ok).toBe(true);
		expect(await team()).toEqual(['sam:creative:member']);
		expect((await set('lead')).ok).toBe(true);
		expect(await team()).toEqual(['sam:creative:lead']);
		expect((await set('none')).ok).toBe(true);
		expect(await team()).toEqual([]);
		const rows = db.raw.prepare(`SELECT count(*) AS n FROM team_members`).get() as { n: number };
		expect(rows.n).toBe(1);
	});

	it('Editor on and off is a grant and its revoke; Undo is the same call back', async () => {
		expect((await act('set', { who: 'rota:sam', field: 'editor', value: 'on' })).ok).toBe(true);
		expect((await listGrants(db)).filter((g) => !g.revokedAt).map((g) => g.role)).toEqual([
			'editor'
		]);
		expect((await act('set', { who: 'rota:sam', field: 'editor', value: 'off' })).ok).toBe(true);
		expect((await listGrants(db)).filter((g) => !g.revokedAt)).toEqual([]);
		expect((await act('set', { who: 'rota:sam', field: 'editor', value: 'on' })).ok).toBe(true);
		expect((await listGrants(db)).filter((g) => !g.revokedAt)).toHaveLength(1);
	});

	it('Pastor is extra access like Editor, on the row and through the add form', async () => {
		expect((await act('set', { who: 'rota:sam', field: 'pastor', value: 'on' })).ok).toBe(true);
		expect((await listGrants(db)).filter((g) => !g.revokedAt).map((g) => g.role)).toEqual([
			'pastor'
		]);
		expect(
			(await act('add', { name: 'Kit Placeholder', email: 'kit@example.com', give: 'pastor' })).ok
		).toBe(true);
		expect((await listGrants(db)).filter((g) => !g.revokedAt && g.role === 'pastor')).toHaveLength(
			2
		);
	});

	it('someone off the rota whose last place went comes back by Undo with their name', async () => {
		expect(
			(await act('add', { name: 'Drew Placeholder', email: 'drew@example.com', give: 'viewer' })).ok
		).toBe(true);
		const key = 'email:drew@example.com';
		expect((await load()).rows.some((r) => r.key === key)).toBe(true);
		expect((await act('set', { who: key, field: 'viewer', value: 'off' })).ok).toBe(true);
		expect((await load()).rows.some((r) => r.key === key)).toBe(false);
		// Undo: the key is no longer on the list, so the name travels with it.
		expect(
			(await act('set', { who: key, name: 'Drew Placeholder', field: 'viewer', value: 'on' })).ok
		).toBe(true);
		expect((await load()).rows.find((r) => r.key === key)?.name).toBe('Drew Placeholder');
		// Without a name, a key that is not on the list is refused.
		expect(
			(await act('set', { who: 'email:nobody@example.com', field: 'viewer', value: 'on' })).status
		).toBe(400);
	});

	it('refuses a name not on the list, a youth change while the account is off, and a bad value', async () => {
		expect(
			(await act('set', { who: 'rota:quinn', field: 'creative', value: 'member' })).status
		).toBe(400);
		expect((await act('set', { who: 'rota:sam', field: 'youth', value: 'member' })).status).toBe(
			400
		);
		expect((await act('set', { who: 'rota:sam', field: 'creative', value: 'boss' })).status).toBe(
			400
		);
		expect((await act('set', { who: 'rota:sam', field: 'admin', value: 'on' })).status).toBe(400);
		expect(await team()).toEqual([]);
	});

	it('never takes away a team place the rota gives, and writes nothing trying', async () => {
		const row: AccessRow = {
			key: 'rota:sam',
			name: 'Sam',
			email: '',
			onRoster: true,
			onRota: true,
			admin: false,
			leaderId: null,
			teams: {
				...emptyTeams(),
				creative: {
					place: 'member',
					floor: true,
					from: ['From the schedule'],
					storedId: null,
					storedLevel: null
				}
			},
			extras: {},
			legacy: [],
			lastSignIn: null
		};
		const r = await setAccess(
			db,
			{ rota: 'Pat', roles: rolesOf('admin') },
			row,
			'creative',
			'none',
			false
		);
		expect(r).toMatchObject({ ok: false, status: 409 });
		expect(await team()).toEqual([]);
		expect(resolveRow([row], 'ROTA:Sam', '')).toBe(row);
	});
});
