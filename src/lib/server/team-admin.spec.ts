// The team writes behind the Roles screen and "Your team" (team-admin.ts), the lead's page
// load and actions, and the screen's privacy rules, over the real migrations (node:sqlite).
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { addMember, removeMember, setLevel } from './team-admin';
import { listTeamMembers } from './team-members';
import {
	addablePeople,
	personKeyOf,
	previewByEmail,
	resolvePersonKey,
	shortLabel,
	teamsScreen
} from './teams-screen';
import { listPeople, listTraining } from './db';

const env: { DB: ReturnType<typeof memoryD1>; ADMIN_EMAILS?: string } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const roles = await import('../../routes/(admin)/admin/people/roles/+page.server.js');
// "Your team" is a part of the Roles and teams page now (step 11); the old address forwards and keeps its actions.
const oldLead = await import('../../routes/(admin)/admin/people/team/+page.server.js');
const lead = {
	/** The Your team part of the page's data (null for anyone who may not have it). */
	load: async (e: never) => ((await roles.load(e)) as { yourTeam: unknown }).yourTeam,
	actions: oldLead.actions
};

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
const youthOn = () =>
	saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, youthAccount: true }, 'On for the test', 'Pat');

// Roles as the real sign-in builds them: base, old grants, and the team roles beside them.
const creativeLead = rolesOf('guest', ['creativeLead'], ['creative:lead']);
const worshipLead = rolesOf('guest', ['worshipLead'], ['worship:lead']);
const youthLead = rolesOf('guest', ['youthApprover'], ['youth:lead']);
const actor = (r: AnyRole[], rota = 'Lee') => ({ rota, roles: r });
const admin = actor(rolesOf('admin'), 'Pat');

const live = async () =>
	(await listTeamMembers(db)).map((m) => `${m.name ?? m.subject}:${m.team}:${m.level}`);
const auditActions = () =>
	(db.raw.prepare(`SELECT action FROM audit ORDER BY id`).all() as { action: string }[]).map(
		(r) => r.action
	);

beforeEach(() => {
	db = memoryD1();
	env.DB = db;
	env.ADMIN_EMAILS = 'pat@example.com';
	person('Sam', 'sam@example.com');
	person('Jordan', 'jordan@example.com');
	person('Pat', 'pat@example.com');
	person('Lee', 'lee@example.com');
	person('Away', 'away@example.com', 'Alumni');
});

describe('a Creative leader adds and removes members of their own team', () => {
	it('adds a Roster person as a member, audited, and takes them off again (archive)', async () => {
		const r = await addMember(db, actor(creativeLead), {
			person: 'Sam',
			team: 'creative',
			level: 'member'
		});
		expect(r.ok).toBe(true);
		expect(await live()).toEqual(['sam:creative:member']);
		const id = (await listTeamMembers(db))[0].id;
		expect((await removeMember(db, actor(creativeLead), id)).ok).toBe(true);
		expect(await live()).toEqual([]);
		// Archived, never deleted: the row stays with who ended it.
		const rows = db.raw.prepare(`SELECT revoked_by FROM team_members`).all() as {
			revoked_by: string | null;
		}[];
		expect(rows).toEqual([{ revoked_by: 'Lee' }]);
		expect(auditActions()).toEqual(['team.add', 'team.archive']);
	});

	it('adds someone off the Roster by name and email, and an address on the Roster adds that person', async () => {
		const off = await addMember(db, actor(creativeLead), {
			name: 'Riley Example',
			email: 'riley@example.org',
			team: 'creative',
			level: 'member'
		});
		expect(off.ok).toBe(true);
		const roster = await addMember(db, actor(creativeLead), {
			name: 'Whoever',
			email: 'JORDAN@example.com',
			team: 'creative',
			level: 'member'
		});
		expect(roster.ok && roster.message).toContain('Jordan');
		expect(await live()).toEqual(
			expect.arrayContaining(['Riley Example:creative:member', 'jordan:creative:member'])
		);
		// The audit keeps the name, never the typed address.
		const audits = db.raw.prepare(`SELECT detail FROM audit`).all() as { detail: string }[];
		expect(JSON.stringify(audits)).not.toContain('riley@example.org');
	});

	it('refuses a name already on the Roster for someone off it, and a person who is not on rota', async () => {
		const clash = await addMember(db, actor(creativeLead), {
			name: 'sam',
			email: 'sam.two@example.org',
			team: 'creative',
			level: 'member'
		});
		expect(clash.ok).toBe(false);
		const away = await addMember(db, actor(creativeLead), {
			person: 'Away',
			team: 'creative',
			level: 'member'
		});
		expect(away.ok).toBe(false);
		expect(await live()).toEqual([]);
	});
});

describe('adding by name and email tells a lead nothing about the Roster', () => {
	const leadActor = { ...actor(creativeLead), short: true };
	const add = (name: string, email: string) =>
		addMember(db, leadActor, { name, email, team: 'creative', level: 'member' });

	it('answers in the typed name whether or not the address is on the Roster', async () => {
		const onRoster = await add('Whoever', 'jordan@example.com');
		const offRoster = await add('Riley Example', 'riley@example.org');
		expect(onRoster.ok && onRoster.message).toBe('Whoever is on the Creative team now.');
		expect(offRoster.ok && offRoster.message).toContain('Riley Example');
		expect(JSON.stringify(onRoster)).not.toContain('Jordan');
	});

	it('takes a typed name that matches a Roster name like any other', async () => {
		const clash = await add('Sam', 'sam.two@example.org');
		const other = await add('Robin', 'robin@example.org');
		expect(clash.ok).toBe(true);
		expect(other.ok).toBe(true);
	});
});

describe('what a lead may not do', () => {
	it('adds to another team: refused', async () => {
		for (const team of ['worship', 'av', 'youth'] as const) {
			const r = await addMember(db, actor(creativeLead), { person: 'Sam', team, level: 'member' });
			expect(r.ok, team).toBe(false);
			expect(!r.ok && r.status, team).toBe(403);
		}
		expect(await live()).toEqual([]);
	});

	it('adds a lead, or moves someone to lead: refused', async () => {
		const r = await addMember(db, actor(creativeLead), {
			person: 'Sam',
			team: 'creative',
			level: 'lead'
		});
		expect(!r.ok && r.status).toBe(403);
		await addMember(db, actor(creativeLead), { person: 'Sam', team: 'creative', level: 'member' });
		const id = (await listTeamMembers(db))[0].id;
		expect((await setLevel(db, actor(creativeLead), id, 'lead')).ok).toBe(false);
		expect((await listTeamMembers(db))[0].level).toBe('member');
	});

	it('removes a lead, or a member of another team: refused', async () => {
		await addMember(db, admin, { person: 'Sam', team: 'creative', level: 'lead' });
		await addMember(db, admin, { person: 'Jordan', team: 'worship', level: 'member' });
		const [samLead, jordan] = await listTeamMembers(db);
		const lead1 = (await listTeamMembers(db)).find((m) => m.level === 'lead')!;
		const other = (await listTeamMembers(db)).find((m) => m.team === 'worship')!;
		expect(samLead && jordan).toBeTruthy();
		expect((await removeMember(db, actor(creativeLead), lead1.id)).ok).toBe(false);
		expect((await removeMember(db, actor(creativeLead), other.id)).ok).toBe(false);
		expect(await live()).toHaveLength(2);
	});

	it('a worship lead adds worship members and nothing on Creative', async () => {
		expect(
			(await addMember(db, actor(worshipLead), { person: 'Sam', team: 'worship', level: 'member' }))
				.ok
		).toBe(true);
		expect(
			(
				await addMember(db, actor(worshipLead), {
					person: 'Sam',
					team: 'creative',
					level: 'member'
				})
			).ok
		).toBe(false);
	});

	it('youth: only the youth lead or an admin, and never while the switch is off', async () => {
		// Off: refused for the youth lead and for an admin.
		expect(
			(await addMember(db, actor(youthLead), { person: 'Sam', team: 'youth', level: 'member' })).ok
		).toBe(false);
		expect((await addMember(db, admin, { person: 'Sam', team: 'youth', level: 'member' })).ok).toBe(
			false
		);
		await youthOn();
		// On: a Creative leader and a worship lead still cannot; the youth lead and an admin can.
		for (const a of [actor(creativeLead), actor(worshipLead)]) {
			expect((await addMember(db, a, { person: 'Sam', team: 'youth', level: 'member' })).ok).toBe(
				false
			);
		}
		expect(
			(await addMember(db, actor(youthLead), { person: 'Sam', team: 'youth', level: 'member' })).ok
		).toBe(true);
		expect(
			(await addMember(db, admin, { person: 'Jordan', team: 'youth', level: 'member' })).ok
		).toBe(true);
		// A youth lead cannot make a youth lead.
		expect(
			(await addMember(db, actor(youthLead), { person: 'Pat', team: 'youth', level: 'lead' })).ok
		).toBe(false);
	});

	it('nobody without a lead role: members, leaders, editors, church staff', async () => {
		for (const r of [
			rolesOf('volunteer', [], ['creative:member']),
			rolesOf('coordinator'),
			rolesOf('guest', ['editor']),
			rolesOf('guest', ['viewer'])
		]) {
			const a = await addMember(db, actor(r), { person: 'Sam', team: 'creative', level: 'member' });
			expect(a.ok, r.join()).toBe(false);
		}
		expect(await live()).toEqual([]);
	});

	it('refuses an AV lead, even for an admin', async () => {
		const r = await addMember(db, admin, { person: 'Sam', team: 'av', level: 'lead' });
		expect(r.ok).toBe(false);
	});
});

describe('admins on the Roles screen', () => {
	it('add any team and level, change a level and remove, each audited', async () => {
		expect(
			(await addMember(db, admin, { person: 'Sam', team: 'worship', level: 'member' })).ok
		).toBe(true);
		const id = (await listTeamMembers(db))[0].id;
		expect((await setLevel(db, admin, id, 'lead')).ok).toBe(true);
		expect((await listTeamMembers(db))[0].level).toBe('lead');
		expect((await setLevel(db, admin, id, 'nope')).ok).toBe(false);
		expect((await removeMember(db, admin, id)).ok).toBe(true);
		expect(auditActions()).toEqual(['team.add', 'team.level', 'team.archive']);
	});
});

describe('the pages: load and actions re-check', () => {
	const locals = (r: AnyRole[], rota = 'Lee'): App.Locals => ({
		user: { id: 'u1', email: `${rota.toLowerCase()}@example.com`, name: rota },
		rota,
		role: r.includes('admin') ? 'admin' : r.includes('guest') ? 'guest' : 'volunteer',
		roles: r,
		shared: false,
		onRota: !r.includes('guest')
	});
	const url = new URL('https://hub.example/admin/people/team');
	const form = (o: Record<string, string>) => {
		const f = new FormData();
		for (const [k, v] of Object.entries(o)) f.set(k, v);
		return new Request('https://hub.example/', { method: 'POST', body: f });
	};
	const call = (fn: unknown, args: Record<string, unknown>) =>
		(fn as (a: unknown) => Promise<unknown>)(args);
	// What the lead's add form posts for a Roster person: an opaque key (the test salt is empty).
	const key = (rota: string) => personKeyOf('', rota);

	it('the lead page opens for each lead, gives an admin the Roles part instead, and refuses everyone else', async () => {
		await youthOn();
		for (const r of [creativeLead, worshipLead, youthLead]) {
			const data = (await call(lead.load, {
				locals: locals(r),
				url,
				depends: () => {}
			})) as { teams: string[] };
			expect(data.teams.length, r.join()).toBe(1);
		}
		// An admin has no "Your team" (they used to be sent to Roles): the page holds Roles for them.
		expect(
			await call(lead.load, { locals: locals(rolesOf('admin'), 'Pat'), url, depends: () => {} })
		).toBeNull();
		const adminPage = (await call(roles.load, {
			locals: locals(rolesOf('admin'), 'Pat'),
			url,
			depends: () => {}
		})) as { rows: unknown[]; parts: { roles: boolean; team: boolean } };
		expect(adminPage.parts).toMatchObject({ roles: true, team: false });
		expect(adminPage.rows).toBeTruthy();
		// A coordinator opens the page (the Teams part is theirs) but is not a team lead: no Your team.
		expect(
			await call(lead.load, { locals: locals(rolesOf('coordinator')), url, depends: () => {} })
		).toBeNull();
		for (const r of [rolesOf('volunteer'), rolesOf('guest', ['editor'])]) {
			await expect(
				call(lead.load, { locals: locals(r), url, depends: () => {} })
			).rejects.toBeTruthy();
		}
	});

	it('hides the youth team from its own lead while the switch is off', async () => {
		const data = (await call(lead.load, {
			locals: locals(youthLead),
			url,
			depends: () => {}
		})) as { teams: string[] };
		expect(data.teams).toEqual([]);
	});

	it('the lead page data holds no full Roster name and no address, only short labels and opaque keys', async () => {
		person('Riley Stone', 'riley.stone@example.com');
		person('Riley Shaw', 'riley.shaw@example.com');
		person('Morgan Fox', 'morgan.fox@example.com');
		await addMember(db, admin, { person: 'Morgan Fox', team: 'creative', level: 'member' });
		await addMember(db, admin, {
			name: 'Jo Offroster',
			email: 'jo@example.org',
			team: 'creative',
			level: 'member'
		});
		// An off-Roster row with no stored name: the page says "Team member", never the address.
		db.raw
			.prepare(
				`INSERT INTO team_members (subject, kind, team, level, granted_by, granted_at, name)
				 VALUES ('nameless.person@example.org', 'email', 'creative', 'member', 'pat', '2026-12-01', NULL)`
			)
			.run();
		const data = (await call(lead.load, {
			locals: locals(creativeLead),
			url,
			depends: () => {}
		})) as {
			teamPeople: { value: string; label: string; onTeams: string[] }[];
			teamRows: { name: string }[];
		};
		expect(data.teamRows.map((r) => r.name)).toContain('Team member');
		// The whole page's data, not only the part: nothing of Roles or Teams rides along for a lead.
		const json = JSON.stringify(
			await call(roles.load, { locals: locals(creativeLead), url, depends: () => {} })
		);
		for (const hidden of [
			'Riley Stone',
			'Riley Shaw',
			'Morgan Fox',
			'Stone',
			'Shaw',
			'Fox',
			'Offroster'
		])
			expect(json, hidden).not.toContain(hidden);
		expect(json).not.toContain('@');
		expect(json).not.toContain('example.');
		const labels = data.teamPeople.map((p) => p.label);
		// First name and last initial; two people who match are numbered.
		expect(labels).toContain('Morgan F.');
		expect(labels).toContain('Riley S. (1)');
		expect(labels).toContain('Riley S. (2)');
		expect(labels).toContain('Sam');
		for (const p of data.teamPeople) expect(p.value).toMatch(/^[0-9a-f]{20}$/);
		// Who is already on the team is marked, so the picker can leave them out.
		expect(data.teamPeople.find((p) => p.label === 'Morgan F.')?.onTeams).toEqual(['creative']);
		expect(data.teamPeople.find((p) => p.label === 'Sam')?.onTeams).toEqual([]);
	});

	it('a key resolves to the Roster name on the server, and a name posted in its place is refused', async () => {
		person('Riley Stone', 'riley.stone@example.com');
		const people = await listPeople(db);
		expect(await resolvePersonKey(people, '', await key('Riley Stone'))).toBe('Riley Stone');
		expect(await resolvePersonKey(people, 'other-salt', await key('Riley Stone'))).toBeNull();
		expect(await resolvePersonKey(people, '', 'Riley Stone')).toBeNull();
		// Not On rota: no key opens them.
		expect(await resolvePersonKey(people, '', await key('Away'))).toBeNull();
		const named = (await call(lead.actions.teamAdd, {
			request: form({ personKey: 'Sam', team: 'creative', level: 'member' }),
			locals: locals(creativeLead),
			url
		})) as { status?: number };
		expect(named.status).toBe(400);
		const ok = (await call(lead.actions.teamAdd, {
			request: form({ personKey: await key('Riley Stone'), team: 'creative', level: 'member' }),
			locals: locals(creativeLead),
			url
		})) as { ok?: boolean; message?: string };
		expect(ok.ok).toBe(true);
		// The reply names them as the picker did, never the full Roster name.
		expect(ok.message).toContain('Riley S.');
		expect(ok.message).not.toContain('Stone');
		expect(await live()).toEqual(['riley stone:creative:member']);
	});

	it('short labels', () => {
		expect(shortLabel('Pat Smith')).toBe('Pat S.');
		expect(shortLabel('Sam')).toBe('Sam');
		expect(shortLabel('  Mary  de Vries ')).toBe('Mary V.');
	});

	it('the lead action adds a member of their team and refuses another team, a lead level and youth', async () => {
		await youthOn();
		const ok = (await call(lead.actions.teamAdd, {
			request: form({ personKey: await key('Sam'), team: 'creative', level: 'member' }),
			locals: locals(creativeLead),
			url
		})) as { ok?: boolean };
		expect(ok.ok).toBe(true);
		const jordan = await key('Jordan');
		for (const body of [
			{ personKey: jordan, team: 'worship', level: 'member' },
			{ personKey: jordan, team: 'creative', level: 'lead' },
			{ personKey: jordan, team: 'youth', level: 'member' },
			{ personKey: jordan, team: 'av', level: 'member' }
		]) {
			const r = (await call(lead.actions.teamAdd, {
				request: form(body),
				locals: locals(creativeLead),
				url
			})) as { status?: number; data?: { message: string } };
			expect(r.status, JSON.stringify(body)).toBe(403);
		}
		expect(await live()).toEqual(['sam:creative:member']);
		// A volunteer posting straight to the action never gets as far as the team rule.
		await expect(
			call(lead.actions.teamAdd, {
				request: form({ personKey: jordan, team: 'creative', level: 'member' }),
				locals: locals(rolesOf('volunteer', [], ['creative:member'])),
				url
			})
		).rejects.toBeTruthy();
	});

	it('the lead action removes a member of their team only', async () => {
		await addMember(db, admin, { person: 'Sam', team: 'creative', level: 'member' });
		await addMember(db, admin, { person: 'Jordan', team: 'worship', level: 'member' });
		const [sam, jordan] = (await listTeamMembers(db)).sort((a, b) => a.team.localeCompare(b.team));
		const refused = (await call(lead.actions.teamRemove, {
			request: form({ id: String(jordan.id) }),
			locals: locals(creativeLead),
			url
		})) as { status?: number };
		expect(refused.status).toBe(403);
		const done = (await call(lead.actions.teamRemove, {
			request: form({ id: String(sam.id) }),
			locals: locals(creativeLead),
			url
		})) as { ok?: boolean };
		expect(done.ok).toBe(true);
		expect(await live()).toEqual(['jordan:worship:member']);
	});

	it('the Roles actions are admin only', async () => {
		const asLead = locals(creativeLead);
		await expect(
			call(roles.actions.set, {
				request: form({ who: 'rota:sam', field: 'creative', value: 'member' }),
				locals: asLead,
				url
			})
		).rejects.toBeTruthy();
		const ok = (await call(roles.actions.set, {
			request: form({ who: 'rota:sam', field: 'creative', value: 'lead' }),
			locals: locals(rolesOf('admin'), 'Pat'),
			url
		})) as { ok?: boolean };
		expect(ok.ok).toBe(true);
		expect(await live()).toEqual(['sam:creative:lead']);
	});
});

describe('the screen and the preview', () => {
	const input = async () => ({
		people: await listPeople(db),
		training: await listTraining(db),
		services: [],
		stored: await listTeamMembers(db),
		today: '2026-12-02',
		youthOn: true
	});

	it('an admin sees every team and an off-Roster address; a lead sees first names of their team only', async () => {
		await addMember(db, admin, { person: 'Sam', team: 'creative', level: 'member' });
		await addMember(db, admin, { person: 'Sam', team: 'worship', level: 'member' });
		await addMember(db, admin, {
			name: 'Riley Example',
			email: 'riley@example.org',
			team: 'creative',
			level: 'member'
		});
		const all = teamsScreen({ ...(await input()), viewer: { mode: 'admin' } });
		expect(all.map((r) => r.name)).toEqual(['Sam', 'Riley Example']);
		expect(all[1].sub).toBe('riley@example.org');
		expect(all[0].teams.map((t) => t.team)).toEqual(['creative', 'worship']);

		const asLead = teamsScreen({
			...(await input()),
			viewer: { mode: 'lead', teams: ['creative'] }
		});
		expect(asLead.map((r) => r.name)).toEqual(['Sam', 'Riley']);
		for (const r of asLead) {
			expect(r.sub).toBe('');
			expect(r.teams.map((t) => t.team)).toEqual(['creative']);
		}
		expect(JSON.stringify(asLead)).not.toMatch(/@|example\.org|worship/i);
	});

	it("marks a lead's own row 'You', by Roster name or by address, and nobody else's", async () => {
		await addMember(db, admin, { person: 'Sam', team: 'creative', level: 'member' });
		await addMember(db, admin, {
			name: 'Riley Example',
			email: 'riley@example.org',
			team: 'creative',
			level: 'lead'
		});
		const youOf = async (me: { rota: string | null; email: string | null }) =>
			teamsScreen({ ...(await input()), viewer: { mode: 'lead', teams: ['creative'], me } })
				.filter((r) => r.you)
				.map((r) => r.name);
		expect(await youOf({ rota: 'Sam', email: null })).toEqual(['Sam']);
		// Off the Roster, a lead is known by the address they signed in with.
		expect(await youOf({ rota: null, email: 'RILEY@example.org' })).toEqual(['Riley']);
		expect(await youOf({ rota: null, email: null })).toEqual([]);
		// The admin screen never marks anyone.
		const all = teamsScreen({ ...(await input()), viewer: { mode: 'admin' } });
		expect(all.some((r) => r.you)).toBe(false);
	});

	it('derived members read from the Training tab and the schedule, with no stored row to remove', async () => {
		db.raw
			.prepare(
				`INSERT INTO training (name, camera, sound, pro, stream, note, sort) VALUES ('Sam', '', 'Trained', '', '', '', 0)`
			)
			.run();
		const rows = teamsScreen({ ...(await input()), viewer: { mode: 'admin' } });
		const sam = rows.find((r) => r.name === 'Sam')!;
		expect(sam.teams).toEqual([
			expect.objectContaining({ team: 'av', derivedFrom: ['From the Training tab'], stored: null })
		]);
	});

	it('hides youth rows while the switch is off', async () => {
		await youthOn();
		await addMember(db, admin, { person: 'Sam', team: 'youth', level: 'member' });
		const base = await input();
		expect(teamsScreen({ ...base, youthOn: true, viewer: { mode: 'admin' } })).toHaveLength(1);
		expect(teamsScreen({ ...base, youthOn: false, viewer: { mode: 'admin' } })).toHaveLength(0);
	});

	it('lists only people On rota to add', async () => {
		expect(addablePeople(await listPeople(db)).map((p) => p.value)).toEqual([
			'Jordan',
			'Lee',
			'Pat',
			'Sam'
		]);
	});

	it('previews through the real access rule and says plainly when someone cannot sign in', async () => {
		const sam = await previewByEmail(db, 'Sam', 'sam@example.com', 'pat@example.com');
		expect(sam.ok && sam.preview.views.map((v) => v.id)).toEqual(['team']);
		const pat = await previewByEmail(db, 'Pat', 'pat@example.com', 'pat@example.com');
		// On rota in the AV column: an AV member too (slice 5 of docs/TEAM-AUDIENCES-PLAN.md).
		expect(pat.ok && pat.preview.who).toEqual(['Admin', 'AV member']);
		const away = await previewByEmail(db, 'Away', 'away@example.com', 'pat@example.com');
		expect(away).toEqual({ ok: false, name: 'Away', reason: 'cannot-sign-in' });
		expect(await previewByEmail(db, 'Nobody', '', undefined)).toEqual({
			ok: false,
			name: 'Nobody',
			reason: 'no-email'
		});
		// A stored Creative row shows in the frame: a member is on Creative, nothing opens beyond it.
		await addMember(db, admin, { person: 'Sam', team: 'creative', level: 'lead' });
		const lead2 = await previewByEmail(db, 'Sam', 'sam@example.com', undefined);
		// Sam is On rota in the AV column, so an AV member as well (slice 5).
		expect(lead2.ok && lead2.preview.who).toEqual(['Team member', 'AV member', 'Creative leader']);
		expect(lead2.ok && lead2.preview.views.map((v) => v.id)).toContain('admin');
		// Both frames and the home come with it: Creative with no Sundays is the social home.
		expect(lead2.ok && lead2.preview.home?.persona).toBe('social');
		expect(lead2.ok && lead2.preview.focus.find((v) => v.id === 'team')?.focused).toBe(true);
	});

	it('the preview and the Roles preview action read only: nothing is written', async () => {
		const before = (db.raw.prepare(`SELECT count(*) AS n FROM audit`).get() as { n: number }).n;
		const f = new FormData();
		f.set('who', 'rota:Sam');
		const r = (await (roles.actions.preview as unknown as (a: unknown) => Promise<unknown>)({
			request: new Request('https://hub.example/', { method: 'POST', body: f }),
			locals: {
				user: { id: 'u', email: 'pat@example.com', name: 'Pat' },
				rota: 'Pat',
				role: 'admin',
				roles: rolesOf('admin'),
				shared: false,
				onRota: true
			},
			url: new URL('https://hub.example/admin/people/roles')
		})) as { view: boolean; preview: { ok: boolean } };
		expect(r.view).toBe(true);
		expect(r.preview.ok).toBe(true);
		expect((db.raw.prepare(`SELECT count(*) AS n FROM audit`).get() as { n: number }).n).toBe(
			before
		);
		// And a name that is not on the list is refused, not looked up.
		f.set('who', 'rota:Nobody');
		const bad = (await (roles.actions.preview as unknown as (a: unknown) => Promise<unknown>)({
			request: new Request('https://hub.example/', { method: 'POST', body: f }),
			locals: {
				user: { id: 'u', email: 'pat@example.com', name: 'Pat' },
				rota: 'Pat',
				role: 'admin',
				roles: rolesOf('admin'),
				shared: false,
				onRota: true
			},
			url: new URL('https://hub.example/admin/people/roles')
		})) as { status?: number };
		expect(bad.status).toBe(400);
	});
});
