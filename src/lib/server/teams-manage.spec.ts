// Slice 8: add, rename, retire and bring back a team. Made-up team `xyz`. A new team's leader can do
// what an existing team's leader does for THEIR team and no more, and retiring gives nobody a role
// while keeping every row.
import { afterEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { loadTeamFeatures, loadTeamNames } from './teams-db';
import { addTeamMember, teamRowsFor } from './team-members';
import {
	bringBackTeam,
	createTeam,
	maySwitch,
	renameTeam,
	retireTeam,
	switchFeatures
} from './teams-manage';
import { adminPages, mayOpenPage } from '#lib/admin-nav.js';
import { TEAM_SWITCHES } from '#lib/team-feature-words.js';
import { CAPABILITY_NAMES, can, rolesOf, type AnyRole } from '#lib/capabilities.js';
import { setTeamNames } from '#lib/team-names.js';
import { featuresOf, grantsOf, setTeamFeatures } from '#lib/team-features.js';
import { chatTeamsOf, ROOM_TEAMS } from '#lib/chat.js';
import { TEAM_IDS, TEAM_LABELS, activeTeamIds, isTeamRole, teamRole } from '#lib/teams.js';

const admin = ['admin'] as AnyRole[];
const avLeader = ['coordinator'] as AnyRole[];

afterEach(() => {
	setTeamNames(null);
	setTeamFeatures(null);
});

async function withX() {
	const db = memoryD1();
	expect(
		await createTeam(db, 'Pat', admin, { key: 'xyz', name: 'Welcome', tone: 'worship' })
	).toEqual({ ok: true, key: 'xyz' });
	await loadTeamNames(db);
	await loadTeamFeatures(db);
	return db;
}

describe('who may manage teams', () => {
	it('an admin or an AV leader may; a team leader, member or volunteer may not', async () => {
		const db = memoryD1();
		for (const roles of [
			['creative:lead'],
			['worship:lead'],
			['creative:member'],
			['volunteer']
		] as AnyRole[][]) {
			expect(can(roles, 'teams.manage')).toBe(false);
			expect(await createTeam(db, 'Pat', roles, { key: 'xyz', name: 'X' })).toEqual({
				ok: false,
				reason: 'forbidden'
			});
		}
		expect(can(admin, 'teams.manage')).toBe(true);
		expect(can(avLeader, 'teams.manage')).toBe(true);
		expect((await createTeam(db, 'Pat', avLeader, { key: 'xyz', name: 'X' })).ok).toBe(true);
	});

	it('refuses a bad, reserved or taken key and a blank name', async () => {
		const db = memoryD1();
		for (const key of ['Bad Key', 'x', '1abc', 'team', 'leaders', 'av'])
			expect((await createTeam(db, 'Pat', admin, { key, name: 'X' })).ok, key).toBe(false);
		expect(await createTeam(db, 'Pat', admin, { key: 'okay', name: '  ' })).toEqual({
			ok: false,
			reason: 'bad-name'
		});
	});
});

describe('a team made later', () => {
	it('gets its row, base and seats features, words, a chat room and roles', async () => {
		const db = await withX();
		expect(TEAM_LABELS.xyz).toBe('Welcome');
		expect(ROOM_TEAMS).toContain('xyz');
		expect(activeTeamIds()).toContain('xyz');
		const feats = await db
			.prepare(`SELECT feature FROM team_features WHERE team = 'xyz' ORDER BY feature`)
			.all<{ feature: string }>();
		expect(feats.results.map((r) => r.feature)).toEqual(['base', 'seats']);
		expect(isTeamRole('xyz:lead')).toBe(true);
		expect(chatTeamsOf(rolesOf('volunteer', [], ['xyz:member']), false)).toContain('xyz');
	});

	it('a person added as its leader leads it: their own team only, nothing hub-wide', async () => {
		const db = await withX();
		const added = await addTeamMember(
			db,
			{ subject: 'Sam', kind: 'rota', team: 'xyz', level: 'lead' },
			'Pat'
		);
		expect(added.ok).toBe(true);
		const stored = await teamRowsFor(db, { rota: 'Sam', email: '' });
		const roles = rolesOf(
			'volunteer',
			[],
			stored.map((s) => teamRole(s.team, s.level)!)
		);
		expect(roles).toContain('xyz:lead');
		// what a Creative leader does for Creative, an x leader does for x
		for (const cap of ['jobs.manage', 'team.news'] as const) {
			expect(can(roles, cap, 'xyz'), cap).toBe(true);
			expect(can(roles, cap, 'creative'), cap).toBe(false);
			expect(can(roles, cap, 'av'), cap).toBe(false);
		}
		// and no more
		for (const cap of [
			'teams.manage',
			'roles.manage',
			'pages.edit',
			'settings.edit',
			'chat.oversee'
		] as const)
			expect(can(roles, cap), cap).toBe(false);
	});

	it('renames, and the words follow', async () => {
		const db = await withX();
		expect((await renameTeam(db, 'Pat', admin, 'xyz', { name: 'Hosts' })).ok).toBe(true);
		await loadTeamNames(db);
		expect(TEAM_LABELS.xyz).toBe('Hosts');
		expect(await renameTeam(db, 'Pat', admin, 'nope', { name: 'N' })).toEqual({
			ok: false,
			reason: 'unknown'
		});
		expect(await renameTeam(db, 'Pat', ['creative:lead'], 'xyz', { name: 'N' })).toEqual({
			ok: false,
			reason: 'forbidden'
		});
	});
});

describe('retire and bring back', () => {
	it('retiring removes the roles and the room and keeps every row; bringing back restores them', async () => {
		const db = await withX();
		await addTeamMember(db, { subject: 'Sam', kind: 'rota', team: 'xyz', level: 'lead' }, 'Pat');
		expect((await retireTeam(db, 'Pat', admin, 'xyz')).ok).toBe(true);
		await loadTeamNames(db);
		expect(isTeamRole('xyz:lead')).toBe(false);
		expect(activeTeamIds()).not.toContain('xyz');
		expect(ROOM_TEAMS).not.toContain('xyz');
		// nobody holds a role in it, whatever is stored
		const stored = await teamRowsFor(db, { rota: 'Sam', email: '' });
		expect(stored).toHaveLength(1); // the row is still there
		const roles = rolesOf(
			'volunteer',
			[],
			stored.map((s) => teamRole(s.team, s.level)!)
		);
		expect(roles).not.toContain('xyz:lead');
		expect(can(roles, 'jobs.manage', 'xyz')).toBe(false);
		// the rows are all still in the tables
		for (const t of ['teams', 'team_features', 'team_members'])
			expect(
				(
					await db
						.prepare(
							`SELECT count(*) AS n FROM ${t} WHERE ${t === 'teams' ? 'key' : 'team'} = 'xyz'`
						)
						.first<{ n: number }>()
				)?.n,
				t
			).toBeGreaterThan(0);

		expect((await bringBackTeam(db, 'Pat', admin, 'xyz')).ok).toBe(true);
		await loadTeamNames(db);
		expect(isTeamRole('xyz:lead')).toBe(true);
		expect(ROOM_TEAMS).toContain('xyz');
		const again = rolesOf(
			'volunteer',
			[],
			stored.map((s) => teamRole(s.team, s.level)!)
		);
		expect(again).toContain('xyz:lead');
	});

	it('refuses to retire a built-in team and anyone without the power', async () => {
		const db = await withX();
		for (const k of ['av', 'creative', 'worship', 'youth'])
			expect(await retireTeam(db, 'Pat', admin, k)).toEqual({ ok: false, reason: 'built-in' });
		expect(await retireTeam(db, 'Pat', ['xyz:lead'] as AnyRole[], 'xyz')).toEqual({
			ok: false,
			reason: 'forbidden'
		});
		expect(await retireTeam(db, 'Pat', admin, 'nope')).toEqual({ ok: false, reason: 'unknown' });
	});
});

describe('switching the parts of a team', () => {
	const feats = async (db: D1Database, team: string) =>
		(
			await db
				.prepare(`SELECT feature FROM team_features WHERE team = ? ORDER BY feature`)
				.bind(team)
				.all<{ feature: string }>()
		).results.map((r) => r.feature);
	const held = (roles: AnyRole[]) => CAPABILITY_NAMES.filter((c) => can(roles, c));

	it('on gives the team exactly that part, off takes it away, and both are written down', async () => {
		const db = await withX();
		const lead = ['guest', 'xyz:lead'] as AnyRole[];
		const member = ['guest', 'xyz:member'] as AnyRole[];
		const before = [held(lead), held(member)];
		expect((await switchFeatures(db, 'Pat', admin, 'xyz', ['seats'], ['seats', 'shoots'])).ok).toBe(
			true
		);
		await loadTeamFeatures(db);
		expect(await feats(db, 'xyz')).toEqual(['base', 'seats', 'shoots']);
		const added = (now: string[], was: string[]) => now.filter((c) => !was.includes(c)).sort();
		expect(added(held(lead), before[0])).toEqual(['shoots.claim', 'shoots.manage', 'shoots.read']);
		expect(added(held(member), before[1])).toEqual(['shoots.claim', 'shoots.read']);
		// The Creative desk stays Creative's, though Shoots is now shared with it.
		const pages = adminPages.filter((p) => mayOpenPage(p, lead)).map((p) => p.href);
		expect(pages).toContain('/admin/shoots');
		expect(pages.filter((h) => h.startsWith('/admin/creative'))).toEqual([]);

		await switchFeatures(db, 'Pat', admin, 'xyz', ['seats', 'shoots'], ['seats']);
		await loadTeamFeatures(db);
		expect([held(lead), held(member)]).toEqual(before);
		const log = await db
			.prepare(`SELECT detail FROM audit WHERE action = 'team.features' ORDER BY rowid`)
			.all<{ detail: string }>();
		expect(log.results.map((r) => JSON.parse(r.detail))).toEqual([
			{ team: 'xyz', on: ['shoots'], off: [] },
			{ team: 'xyz', on: [], off: ['shoots'] }
		]);
	});

	it('without Rota its leader is asked none of the lead rows', async () => {
		const db = await withX();
		const lead = ['guest', 'xyz:lead'] as AnyRole[];
		expect(can(lead, 'enquiries.read', 'xyz')).toBe(true);
		await switchFeatures(db, 'Pat', admin, 'xyz', ['seats'], []);
		await loadTeamFeatures(db);
		for (const c of ['enquiries.read', 'minors.read', 'rota.edit', 'jobs.manage'] as const)
			expect(can(lead, c, 'xyz'), c).toBe(false);
		expect(can(lead, 'teams.lead')).toBe(true);
	});

	it('its leader holds whatever its members do, for every part', async () => {
		const db = await withX();
		for (const s of TEAM_SWITCHES) {
			await switchFeatures(db, 'Pat', admin, 'xyz', [], [s.feature]);
			await loadTeamFeatures(db);
			const lead = held(['guest', 'xyz:lead'] as AnyRole[]);
			for (const c of held(['guest', 'xyz:member'] as AnyRole[])) expect(lead, c).toContain(c);
		}
	});

	it('moves only what this person moved', async () => {
		const db = await withX();
		// Two leaders open the sheet with only Rota on; each switches a different part on.
		await switchFeatures(db, 'Pat', admin, 'xyz', ['seats'], ['seats', 'live']);
		await switchFeatures(db, 'Sam', admin, 'xyz', ['seats'], ['seats', 'booth']);
		expect(await feats(db, 'xyz')).toEqual(['base', 'booth', 'live', 'seats']);
	});

	it('refuses the first four teams, the fixed parts, a retired or unknown team, and anyone without the power', async () => {
		const db = await withX();
		const all = async () =>
			(await db.prepare(`SELECT team, feature FROM team_features ORDER BY 1, 2`).all()).results;
		const before = await all();
		const no = (key: string, was: string[], now: string[], roles = admin) =>
			switchFeatures(db, 'Pat', roles, key, was, now).then((r) => (r.ok ? 'ok' : r.reason));
		for (const k of TEAM_IDS) {
			expect(await no(k, [...featuresOf(k)], [])).toBe('built-in');
			expect(await no(k, [], ['shoots'])).toBe('built-in');
		}
		for (const f of ['youth', 'chatmod', 'base', 'band', 'choir', 'orders', 'core', 'made-up']) {
			expect(await no('xyz', [], [f]), f).toBe('locked');
			expect(await no('xyz', [f], []), f).toBe('locked');
		}
		expect(await no('nope', [], ['live'])).toBe('unknown');
		for (const roles of [
			['xyz:lead'],
			['creative:lead'],
			['worship:lead'],
			['volunteer'],
			['editor']
		] as AnyRole[][])
			expect(await no('xyz', [], ['live'], roles)).toBe('forbidden');
		expect(await all()).toEqual(before);
		await retireTeam(db, 'Pat', admin, 'xyz');
		expect(await no('xyz', [], ['live'])).toBe('retired');
	});

	it('an AV leader gives only parts they hold themselves', async () => {
		const db = await withX();
		const open = TEAM_SWITCHES.filter((s) => maySwitch(avLeader, s.feature)).map((s) => s.feature);
		expect(open).toEqual(['seats', 'live', 'booth', 'shoots', 'social']);
		for (const f of open)
			for (const c of grantsOf(f)) expect(can(avLeader, c), `${f} ${c}`).toBe(true);
		expect(await switchFeatures(db, 'Pat', avLeader, 'xyz', [], ['studio'])).toEqual({
			ok: false,
			reason: 'not-yours'
		});
		expect(TEAM_SWITCHES.every((s) => maySwitch(admin, s.feature))).toBe(true);
	});
});
