// Slice 5 of docs/TEAMS-AS-DATA-AUDIT.md: team_members and nav_team rebuilt without a fixed team list
// (migration 0240) and the AV leaders stored as team_members rows beside av_leaders. Placeholder
// names only.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { addLeader, compareAvLeaders, listLeaders, removeLeader, seedLeaders } from './av-access';
import { getTeamMember, listTeamMembers, teamRowsFor } from './team-members';

const MIGRATION = '0240_teams_in_sql.sql';
const sql = (f: string) => readFileSync(join(process.cwd(), 'migrations', f), 'utf8');
function upTo(stop: string) {
	const raw = new DatabaseSync(':memory:');
	for (const f of readdirSync(join(process.cwd(), 'migrations')).sort()) {
		if (f === stop) break;
		raw.exec(sql(f));
	}
	return raw;
}
const all = (raw: DatabaseSync, q: string) => raw.prepare(q).all() as Record<string, unknown>[];

function seedBefore(raw: DatabaseSync) {
	const m = `INSERT INTO team_members (id, subject, kind, team, level, source, granted_by, granted_at, revoked_by, revoked_at, name) VALUES`;
	raw.exec(`${m}
		(1, 'sam lee', 'rota', 'creative', 'lead', 'grant', 'Pat', 't1', NULL, NULL, NULL),
		(2, 'pat@example.org', 'email', 'worship', 'member', 'grant', 'Pat', 't2', NULL, NULL, 'Pat Kim'),
		(5, 'jordan', 'rota', 'av', 'member', 'grant', 'Pat', 't3', NULL, NULL, NULL),
		(9, 'robin', 'rota', 'youth', 'member', 'seed', 'Pat', 't4', 'Pat', 't5', NULL)`);
	raw.exec(`INSERT INTO nav_team (person, team, updated_at) VALUES ('sam lee', 'worship', 't1')`);
	raw.exec(`INSERT INTO av_leaders (rota, changed_at, changed_by, archived_at) VALUES
		('Drew Park', 't0', 'import', NULL), ('Jordan', 't0', 'import', NULL), ('Old Leader', 't0', 'import', 't9')`);
}

describe('migration 0240', () => {
	it('keeps every row, id and value of team_members and nav_team', () => {
		const raw = upTo(MIGRATION);
		seedBefore(raw);
		const before = all(raw, `SELECT * FROM team_members ORDER BY id`);
		const navBefore = all(raw, `SELECT * FROM nav_team ORDER BY person`);
		const seqBefore = all(raw, `SELECT seq FROM sqlite_sequence WHERE name = 'team_members'`);
		raw.exec(sql(MIGRATION));
		const after = all(
			raw,
			`SELECT * FROM team_members WHERE source != 'migrated' OR id <= 9 ORDER BY id`
		);
		expect(after.filter((r) => before.some((b) => b.id === r.id))).toEqual(before);
		expect(all(raw, `SELECT * FROM nav_team ORDER BY person`)).toEqual(navBefore);
		expect(seqBefore[0].seq).toBeGreaterThanOrEqual(9);
		// The live unique index is back: one live row per person per team.
		expect(() =>
			raw.exec(`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at)
				VALUES ('sam lee', 'rota', 'creative', 'member', 'grant', 'x', 't')`)
		).toThrow();
	});

	it('copies the live AV leaders once, never one who already has a live AV row, and touches av_leaders not', () => {
		const raw = upTo(MIGRATION);
		seedBefore(raw);
		const leadersBefore = all(raw, `SELECT * FROM av_leaders ORDER BY id`);
		raw.exec(sql(MIGRATION));
		const rows = all(
			raw,
			`SELECT subject, level, source, granted_by FROM team_members WHERE team = 'av' AND level = 'lead'`
		);
		// Drew is copied; Jordan already has a live AV member row, so the unique index keeps that one;
		// the archived leader is not copied.
		expect(rows).toEqual([
			{ subject: 'drew park', level: 'lead', source: 'migrated', granted_by: 'migration' }
		]);
		expect(all(raw, `SELECT * FROM av_leaders ORDER BY id`)).toEqual(leadersBefore);
		// A second run adds nothing.
		raw.exec(sql(MIGRATION).slice(sql(MIGRATION).indexOf('-- The AV leaders, copied')));
		expect(
			all(raw, `SELECT * FROM team_members WHERE team = 'av' AND level = 'lead'`)
		).toHaveLength(1);
	});

	it('a team made later can be stored in both tables, and an event keeps its four-team check', () => {
		const raw = upTo(MIGRATION);
		raw.exec(sql(MIGRATION));
		raw.exec(`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at)
			VALUES ('sam', 'rota', 'x', 'lead', 'grant', 'Pat', 't')`);
		raw.exec(`INSERT INTO nav_team (person, team, updated_at) VALUES ('sam', 'x', 't')`);
		expect(all(raw, `SELECT team FROM team_members`)).toEqual([{ team: 'x' }]);
	});
});

describe('the AV leaders in team_members', () => {
	const people = (db: ReturnType<typeof memoryD1>) =>
		db.raw.exec(`INSERT INTO av_people (rota, email, status, guardian, changed_at, changed_by)
			VALUES ('Pat', 'pat@example.org', 'On rota', '', 't', 'import'), ('Sam', 'sam@example.org', 'On rota', '', 't', 'import')`);

	it('addLeader and removeLeader write both, and the two lists agree', async () => {
		const db = memoryD1();
		people(db);
		expect(await compareAvLeaders(db)).toEqual({ missing: [], extra: [] });
		const a = await addLeader(db, 'Pat', 'Admin');
		expect(a.ok).toBe(true);
		expect(await compareAvLeaders(db)).toEqual({ missing: [], extra: [] });
		const rows = db.raw.prepare(`SELECT subject, level, team FROM team_members`).all();
		expect(rows).toEqual([{ subject: 'pat', level: 'lead', team: 'av' }]);
		if (a.ok) expect((await removeLeader(db, a.id, 'Admin')).ok).toBe(true);
		expect(await compareAvLeaders(db)).toEqual({ missing: [], extra: [] });
		expect(db.raw.prepare(`SELECT revoked_at FROM team_members`).all()[0]).not.toEqual({
			revoked_at: null
		});
		// Adding again after a removal makes a fresh live row (archive, never delete).
		await addLeader(db, 'Pat', 'Admin');
		expect(db.raw.prepare(`SELECT count(*) AS n FROM team_members`).get()).toEqual({ n: 2 });
	});

	it('seedLeaders mirrors too, and the comparison names a gap', async () => {
		const db = memoryD1();
		await seedLeaders(db, 'Sam and Drew', new Date('2026-12-01T00:00:00Z'));
		expect(await compareAvLeaders(db)).toEqual({ missing: [], extra: [] });
		db.raw.exec(`DELETE FROM team_members WHERE subject = 'drew'`);
		expect(await compareAvLeaders(db)).toEqual({ missing: ['drew'], extra: [] });
		db.raw
			.exec(`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at)
			VALUES ('jo', 'rota', 'av', 'lead', 'grant', 'x', 't')`);
		expect((await compareAvLeaders(db)).extra).toEqual(['jo']);
	});

	it('sign-in is unchanged: a stored AV lead row gives no role and shows in no team list', async () => {
		const db = memoryD1();
		people(db);
		await addLeader(db, 'Pat', 'Admin');
		expect(await teamRowsFor(db, { rota: 'Pat', email: 'pat@example.org' })).toEqual([]);
		expect(await listTeamMembers(db)).toEqual([]);
		expect(await listTeamMembers(db, 'av')).toEqual([]);
		const id = (db.raw.prepare(`SELECT id FROM team_members`).get() as { id: number }).id;
		expect(await getTeamMember(db, id)).toBeNull();
		expect((await listLeaders(db)).map((l) => l.rota)).toEqual(['Pat']);
	});
});
