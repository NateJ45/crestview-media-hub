// scripts/teams-migrate-lib.mjs (docs/TEAMS-PLAN.md step 6) over the real migrations: the grant
// copy, its verify and archive, the Creative seed, and the lock-out report. Placeholder names;
// nothing here touches a remote database.
import { beforeEach, describe, expect, it } from 'vitest';
import {
	GRANTS_QUERY,
	MEMBERS_QUERY,
	MIGRATOR,
	PEOPLE_QUERY,
	SEEDER,
	SERVICES_QUERY,
	TRAINING_QUERY,
	actorsQueries,
	archiveSql,
	checkReport,
	grantsSql,
	planGrants,
	planSeed,
	seedMarkdown,
	seedSql,
	serviceOf,
	tally,
	unverifiedGrants,
	whyText,
	type GrantRow,
	type MemberRow
} from '../../../scripts/teams-migrate-lib.mjs';
import { memoryD1 } from './d1-sqlite.testutil';
import { accessFor } from './access';
import { teamRowsFor } from './team-members';
import { rolesOf, type GrantRole } from '#lib/capabilities.js';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const NOW = '2026-12-02T12:00:00.000Z';
const TODAY = '2026-12-02';
const all = <T>(sql: string) => db.raw.prepare(sql).all() as T[];
const run = (statements: string[]) => statements.forEach((s) => db.raw.exec(s));

const addGrant = (
	subject: string,
	kind: 'rota' | 'email',
	role: string,
	name: string | null = null
) =>
	db.raw
		.prepare(
			`INSERT INTO role_grants (subject, kind, role, granted_by, granted_at, name) VALUES (?, ?, ?, 'Nathan', '2026-01-01T00:00:00Z', ?)`
		)
		.run(subject, kind, role, name);
const addMember = (subject: string, team: string, level: string) =>
	db.raw
		.prepare(
			`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at) VALUES (?, 'rota', ?, ?, 'grant', 'Nathan', '2026-01-01T00:00:00Z')`
		)
		.run(subject, team, level);

describe('grants', () => {
	function seedGrants() {
		addGrant('sam', 'rota', 'worship');
		addGrant('sam', 'rota', 'worshipLead');
		addGrant('pat', 'rota', 'creativeLead');
		addGrant('lee@example.com', 'email', 'youthApprover', 'Lee');
		addGrant('jordan', 'rota', 'youthCreator');
		addGrant('robin', 'rota', 'editor'); // not an old grant: untouched
		addGrant('old', 'rota', 'worship');
		db.raw.exec(
			`UPDATE role_grants SET revoked_at = '2026-02-01T00:00:00Z', revoked_by = 'Nathan' WHERE subject = 'old'`
		);
		addMember('pat', 'creative', 'member'); // lower than the grant: raised
		addMember('jordan', 'youth', 'member'); // already there: left alone
	}
	const grants = () => all<GrantRow>(GRANTS_QUERY);
	const members = () => all<MemberRow>(MEMBERS_QUERY);

	it('plans one row per person and team at the highest level, raises, and skips what exists', () => {
		seedGrants();
		expect(grants()).toHaveLength(5); // editor and the archived one are not read
		const plan = planGrants(grants(), members());
		expect(plan.inserts.map((w) => `${w.subject} ${w.team} ${w.level}`)).toEqual([
			'lee@example.com youth lead',
			'sam worship lead'
		]);
		expect(plan.raises.map((r) => `${r.subject} ${r.from}>${r.level}`)).toEqual([
			'pat member>lead'
		]);
		expect(plan.skips.map((s) => s.subject)).toEqual(['jordan']);
		expect(plan.grantIds).toHaveLength(5);
	});

	it('writes the rows as migrated, audited like the screen, with no address in the audit', () => {
		seedGrants();
		run(grantsSql(planGrants(grants(), members()), NOW));
		const rows = all<Record<string, string | null>>(
			`SELECT subject, kind, team, level, source, granted_by, granted_at, name, revoked_at FROM team_members ORDER BY id`
		);
		const sam = rows.find((r) => r.subject === 'sam')!;
		expect(sam).toMatchObject({
			team: 'worship',
			level: 'lead',
			source: 'migrated',
			granted_by: MIGRATOR,
			granted_at: NOW,
			name: null
		});
		const lee = rows.find((r) => r.subject === 'lee@example.com')!;
		expect(lee).toMatchObject({ kind: 'email', team: 'youth', level: 'lead', name: 'Lee' });
		expect(rows.find((r) => r.subject === 'pat')!.level).toBe('lead');
		expect(rows.filter((r) => r.subject === 'jordan')).toHaveLength(1);
		const audit = all<{ who: string; action: string; detail: string }>(
			`SELECT who, action, detail FROM audit ORDER BY id`
		);
		expect(audit.map((a) => a.action).sort()).toEqual(['team.add', 'team.add', 'team.level']);
		expect(audit.every((a) => a.who === MIGRATOR)).toBe(true);
		expect(audit.map((a) => a.detail).join()).not.toContain('example.com');
		expect(
			JSON.parse(audit.find((a) => a.action === 'team.add' && a.detail.includes('Lee'))!.detail)
		).toMatchObject({ subject: 'Lee', kind: 'email', team: 'youth', level: 'lead' });
	});

	it('verifies from the database: unverified before the write, clean after, and a lower row is not enough', () => {
		seedGrants();
		expect(unverifiedGrants(grants(), members()).map((m) => m.role)).toEqual([
			'worship',
			'worshipLead',
			'creativeLead',
			'youthApprover'
		]);
		expect(unverifiedGrants(grants(), members()).find((m) => m.role === 'youthApprover')!.who).toBe(
			'Lee'
		);
		run(grantsSql(planGrants(grants(), members()), NOW));
		expect(unverifiedGrants(grants(), members())).toEqual([]);
	});

	it('archives the old grants only, keeping every row, and a second run has nothing to do', () => {
		seedGrants();
		const plan = planGrants(grants(), members());
		run(grantsSql(plan, NOW));
		const before = all(`SELECT * FROM role_grants`).length;
		run(archiveSql(plan.grantIds, NOW));
		expect(all(`SELECT * FROM role_grants`)).toHaveLength(before); // archive, never delete
		const live = all<{ role: string }>(`SELECT role FROM role_grants WHERE revoked_at IS NULL`);
		expect(live.map((g) => g.role)).toEqual(['editor']);
		const done = all<{ revoked_by: string; revoked_at: string }>(
			`SELECT revoked_by, revoked_at FROM role_grants WHERE subject = 'sam'`
		);
		expect(done.every((d) => d.revoked_by === MIGRATOR && d.revoked_at === NOW)).toBe(true);
		// The one already archived by Nathan keeps his mark.
		expect(
			all<{ revoked_by: string }>(`SELECT revoked_by FROM role_grants WHERE subject = 'old'`)[0]
				.revoked_by
		).toBe('Nathan');
		const again = planGrants(grants(), members());
		expect(again.inserts).toEqual([]);
		expect(again.grantIds).toEqual([]);
		expect(
			all<{ action: string }>(`SELECT action FROM audit`).filter((a) => a.action === 'role.revoke')
		).toHaveLength(5);
		// Archiving the same ids again logs nothing: the audit row only fires for a live grant.
		run(archiveSql(plan.grantIds, NOW));
		expect(
			all<{ action: string }>(`SELECT action FROM audit`).filter((a) => a.action === 'role.revoke')
		).toHaveLength(5);
	});

	it('hands out the same roles after the move as the grants did before (grants archived, rows stored)', async () => {
		seedGrants();
		const person = { rota: 'Sam', email: 'sam@example.com', status: 'On rota' };
		const base = {
			email: person.email,
			person,
			coordinatorsText: '',
			adminEmailsText: '',
			youthOn: true
		};
		const before = accessFor({ ...base, grants: ['worship', 'worshipLead'] as GrantRole[] })!;
		const plan = planGrants(grants(), members());
		run(grantsSql(plan, NOW));
		run(archiveSql(plan.grantIds, NOW));
		const after = accessFor({ ...base, grants: [], teamRows: await teamRowsFor(db, person) })!;
		const teamRoles = (r: readonly unknown[]) => r.filter((x) => String(x).includes(':')).sort();
		expect(teamRoles(after.roles)).toEqual(teamRoles(before.roles));
		expect(rolesOf('volunteer', [], teamRoles(after.roles) as never)).toContain('worship:lead');
	});
});

describe('seed', () => {
	const addPost = (id: string, o: Partial<Record<string, string | null>> & { account?: string }) =>
		db.raw
			.prepare(
				`INSERT INTO social_posts (id, week, format, title, created_by, created_at, updated_by, updated_at, account, maker, posted_by, people_checked_by)
				 VALUES (?, '2026-11-30', 'quote', 'A post', ?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.run(
				id,
				o.created_by ?? 'Pat',
				o.at ?? '2026-11-20T10:00:00Z',
				o.updated_by ?? o.created_by ?? 'Pat',
				o.at ?? '2026-11-20T10:00:00Z',
				o.account ?? 'main',
				o.maker ?? null,
				o.posted_by ?? null,
				o.people_checked_by ?? null
			);
	const claim = (person: string, at = '2026-11-01T10:00:00Z', archived: string | null = null) => {
		const shoot = `s-${person}-${at}`;
		db.raw
			.prepare(
				`INSERT INTO shoots (id, date, start, title, kind, needs, created_by, created_at, updated_at) VALUES (?, '2026-11-02', '10:00', 'Shoot', 'photo', 2, 'Nathan', ?, ?)`
			)
			.run(shoot, at, at);
		db.raw
			.prepare(
				`INSERT INTO shoot_claims (shoot_id, person, job, claimed_at, archived_at) VALUES (?, ?, 'photo', ?, ?)`
			)
			.run(shoot, person, at, archived);
	};
	const person = (rota: string, status = 'On rota') =>
		db.raw
			.prepare(`INSERT INTO people (rota, full, status, email, sort) VALUES (?, '', ?, ?, 0)`)
			.run(rota, status, `${rota.toLowerCase()}@example.com`);

	function seedData() {
		['Sam', 'Pat', 'Jordan', 'Robin', 'Casey', 'Alex', 'Drew'].forEach((n) => person(n));
		addPost('1', { created_by: 'Pat', maker: 'Pat' });
		addPost('2', { created_by: 'Pat', maker: 'Sam', posted_by: 'Sam' });
		addPost('3', {
			created_by: 'Pat',
			maker: 'Pat',
			updated_by: 'Robin',
			people_checked_by: 'Robin'
		});
		addPost('4', { created_by: 'Jordan', account: 'youth', maker: 'Jordan' }); // youth: left out
		addPost('5', { created_by: 'Alex', at: '2025-01-01T00:00:00Z' }); // too old
		addPost('6', { created_by: 'Stranger', maker: 'Stranger' }); // not on the Roster
		addPost('7', { created_by: 'Drew', maker: 'Drew' }); // a coordinator
		claim('Casey');
		claim('Alex', '2026-11-05T00:00:00Z', '2026-11-06T00:00:00Z'); // unclaimed: not counted
		// Pat is a derived Creative member (a photo slot in the window); Sam is not.
		db.raw
			.prepare(`INSERT INTO services (id, date, photo, sort) VALUES ('d1', '2026-11-15', 'Pat', 0)`)
			.run();
	}
	const plan = () =>
		planSeed({
			actors: actorsQueries('2026-06-03').flatMap((q) =>
				all<{ name: string | null; what: string; n: number }>(q)
			),
			people: all(PEOPLE_QUERY),
			training: all(TRAINING_QUERY),
			services: all<Record<string, unknown>>(SERVICES_QUERY('2026-06-03')).map(serviceOf),
			members: all<MemberRow>(MEMBERS_QUERY),
			today: TODAY,
			skipNames: ['drew']
		});

	it('names Roster people who worked the desk or a shoot in 26 weeks and are not already Creative', () => {
		seedData();
		const p = plan();
		expect(p.add.map((r) => [r.name, r.why])).toEqual([
			['Casey', 'claimed 1 shoot'],
			['Robin', 'checked 1 post, moved 1 post'],
			['Sam', 'made 1 post, posted 1']
		]);
		expect(p.covered.map((r) => r.name)).toEqual(['Pat']); // derived from the schedule
		expect(p.coordinators.map((r) => r.name)).toEqual(['Drew']);
		expect(p.unmatched.map((r) => r.name)).toEqual(['stranger']);
	});

	it('leaves out someone with a live stored Creative row, and sees a Training mark as Creative', () => {
		seedData();
		addMember('sam', 'creative', 'member');
		db.raw
			.prepare(`INSERT INTO training (name, photo, sort) VALUES ('Robin', 'Training', 0)`)
			.run();
		expect(plan().add.map((r) => r.name)).toEqual(['Casey']);
	});

	it('inserts seed rows with source seed, audited, and a second run adds none', () => {
		seedData();
		run(seedSql(plan(), NOW));
		const rows = all<Record<string, string>>(
			`SELECT subject, team, level, source, granted_by FROM team_members ORDER BY subject`
		);
		expect(rows).toEqual([
			{ subject: 'casey', team: 'creative', level: 'member', source: 'seed', granted_by: SEEDER },
			{ subject: 'robin', team: 'creative', level: 'member', source: 'seed', granted_by: SEEDER },
			{ subject: 'sam', team: 'creative', level: 'member', source: 'seed', granted_by: SEEDER }
		]);
		expect(all<{ who: string }>(`SELECT who FROM audit`).every((a) => a.who === SEEDER)).toBe(true);
		expect(plan().add).toEqual([]);
	});

	it('writes the list as a Markdown table of name and why', () => {
		seedData();
		const md = seedMarkdown(plan(), { today: TODAY, since: '2026-06-03' });
		expect(md).toContain('| Name | Why | Roster status |');
		expect(md).toContain('| Casey | claimed 1 shoot | On rota |');
		expect(md).toContain('## Names not on the Roster (not seeded)');
	});

	it('tallies and words the reasons', () => {
		expect(whyText({ made: 3, claimed: 1 })).toBe('made 3 posts, claimed 1 shoot');
		expect(
			tally([
				{ name: ' Sam ', what: 'made', n: 1 },
				{ name: 'sam', what: 'made', n: 2 }
			]).get('sam')
		).toEqual({ made: 3 });
	});
});

describe('check', () => {
	const people = [
		{ rota: 'Sam', email: 'sam@example.com', status: 'On rota' },
		{ rota: 'Pat', email: 'pat@example.com', status: 'On rota' },
		{ rota: 'Jordan', email: 'jordan@example.com', status: 'On rota' },
		{ rota: 'Kit', email: 'kit@example.com', status: 'On rota' }
	];
	const services = [
		serviceOf({ date: '2026-11-15', photo: 'Pat' }) // Pat is derived Creative
	];
	// The row as it stood before step 7 (the live map has moved on, and the check compares to "now").
	const OLD_SOCIAL_READ = ['volunteer', 'coordinator', 'admin', 'creative:lead'];
	const base = {
		capability: 'social.read',
		people,
		grants: [] as GrantRow[],
		members: [] as MemberRow[],
		training: [],
		services,
		setupCoordinators: 'Kit',
		adminEmails: '',
		today: TODAY
	};

	it('lists who would lose social.read under creative:member, and who used it', () => {
		const usage = new Map([
			['sam', 4],
			['pat', 2],
			['kit', 9]
		]);
		const r = checkReport({
			...base,
			now: OLD_SOCIAL_READ,
			after: ['creative:member', 'coordinator', 'admin'],
			usage
		});
		// Today every volunteer can; after: Pat (derived Creative) and Kit (coordinator) only.
		expect(r.before).toEqual(['Jordan', 'Kit', 'Pat', 'Sam']);
		expect(r.after).toEqual(['Kit', 'Pat']);
		expect(r.lost).toEqual(['Jordan', 'Sam']);
		expect(r.usedAndLost).toEqual([{ name: 'Sam', uses: 4 }]);
		expect(r.gained).toEqual([]);
		expect(r.traced).toBe(true);
	});

	it('counts a stored Creative row and an old creative lead grant, and an off-Roster lead by name only', () => {
		const r = checkReport({
			...base,
			now: OLD_SOCIAL_READ,
			after: ['creative:member', 'creative:lead', 'coordinator', 'admin'],
			members: [{ id: 1, subject: 'sam', kind: 'rota', team: 'creative', level: 'member' }],
			grants: [
				{ id: 2, subject: 'lee@example.com', kind: 'email', role: 'creativeLead', name: 'Lee' }
			],
			usage: null
		});
		expect(r.after).toEqual(['Kit', 'Lee', 'Pat', 'Sam']);
		expect(r.lost).toEqual(['Jordan']);
		expect(r.traced).toBe(false);
		expect(JSON.stringify(r)).not.toContain('lee@example.com');
	});

	it('refuses a capability that does not exist', () => {
		expect(() =>
			checkReport({ ...base, capability: 'nope.nothing', after: ['admin'], usage: null })
		).toThrow();
	});
});
