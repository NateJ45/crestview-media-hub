import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { loadTeamNames, readTeams } from './teams-db';
import { setTeamNames } from '#lib/team-names.js';
import { DEFAULT_TEAM_LABELS, TEAM_IDS, TEAM_LABELS, teamRoleLabel } from '#lib/teams.js';
import { WORKSPACE_LABELS } from '#lib/team-focus.js';
import { LEADER_TEAM_LABELS } from '#lib/capabilities.js';
import { QUEUE_TEAM_LABELS } from '#lib/admin-queue.js';
import { CHAT_LEADER_LABELS, roomLabel } from '#lib/chat.js';

// What each table of words said before the `teams` table existed (docs/TEAMS-AS-DATA-AUDIT.md,
// slice 2). Written out on purpose, never read from the code under test.
const TODAY = {
	team: { av: 'AV', creative: 'Creative', youth: 'Youth social', worship: 'Worship' },
	workspace: { av: 'AV Team', creative: 'Creative', worship: 'Worship band' },
	room: { av: 'AV team', creative: 'Creative team', worship: 'Worship team', youth: 'Youth team' }
};

const room = (team: (typeof TEAM_IDS)[number]) =>
	roomLabel({ kind: 'team', team, title: '', id: `team:${team}` });

afterEach(() => setTeamNames(null));

describe('the teams table', () => {
	it('seeds four rows with today words', async () => {
		const rows = await readTeams(memoryD1());
		expect(rows.map((r) => r.key)).toEqual(['av', 'creative', 'worship', 'youth']);
		for (const r of rows) {
			expect(r.name, r.key).toBe(TODAY.team[r.key as keyof typeof TODAY.team]);
			expect(r.retiredAt).toBeNull();
		}
		expect(rows.filter((r) => r.listed).map((r) => r.key)).toEqual(['av', 'creative', 'worship']);
	});

	it('reads the same on screen as the code defaults, in every table of words', async () => {
		await loadTeamNames(memoryD1());
		expect({ ...TEAM_LABELS }).toEqual(TODAY.team);
		expect({ ...DEFAULT_TEAM_LABELS }).toEqual(TODAY.team);
		expect({ ...WORKSPACE_LABELS }).toEqual(TODAY.workspace);
		expect({ ...LEADER_TEAM_LABELS }).toEqual({ av: 'AV', creative: 'Creative' });
		expect({ ...QUEUE_TEAM_LABELS }).toEqual({
			av: 'AV',
			creative: 'Creative',
			worship: 'Worship'
		});
		expect({ ...CHAT_LEADER_LABELS }).toEqual({
			av: 'AV',
			creative: 'Creative',
			worship: 'Worship'
		});
		for (const t of TEAM_IDS) expect(room(t), t).toBe(TODAY.room[t]);
		expect(teamRoleLabel('creative:lead')).toBe('Creative leader');
	});

	it('renaming a row renames the team on screen, and only that team', async () => {
		const db = memoryD1();
		db.raw.exec(
			`UPDATE teams SET name = 'Visuals', workspace_name = 'Visuals Team' WHERE key = 'creative'`
		);
		await loadTeamNames(db);
		expect(TEAM_LABELS.creative).toBe('Visuals');
		expect(WORKSPACE_LABELS.creative).toBe('Visuals Team');
		expect(LEADER_TEAM_LABELS.creative).toBe('Visuals');
		expect(QUEUE_TEAM_LABELS.creative).toBe('Visuals');
		expect(CHAT_LEADER_LABELS.creative).toBe('Visuals');
		expect(room('creative')).toBe('Visuals team');
		expect(teamRoleLabel('creative:member')).toBe('Visuals member');
		expect(TEAM_LABELS.av).toBe('AV');
		expect(WORKSPACE_LABELS.av).toBe('AV Team');
		expect(room('av')).toBe('AV team');
	});

	it('a missing, blank or unknown row falls back to the code default', async () => {
		const db = memoryD1();
		db.raw.exec(`DELETE FROM teams WHERE key = 'worship';
			UPDATE teams SET name = '   ', workspace_name = '' WHERE key = 'av';
			INSERT INTO teams (key, name) VALUES ('newteam', 'Not In Code')`);
		await loadTeamNames(db);
		expect(TEAM_LABELS.worship).toBe('Worship');
		expect(WORKSPACE_LABELS.worship).toBe('Worship band');
		expect(TEAM_LABELS.av).toBe('AV');
		expect(WORKSPACE_LABELS.av).toBe('AV Team');
		// Slice 7: a team in the table now gets its words (the four built-in teams are still all there).
		expect(Object.keys(TEAM_LABELS).sort()).toEqual([...TEAM_IDS, 'newteam'].sort());
		expect(TEAM_LABELS.newteam).toBe('Not In Code');
	});

	it('a table that cannot be read keeps every default and never throws', async () => {
		const db = memoryD1();
		db.raw.exec('DROP TABLE teams');
		const err = vi.spyOn(console, 'error').mockImplementation(() => {});
		await expect(loadTeamNames(db)).resolves.toEqual([]);
		expect({ ...TEAM_LABELS }).toEqual(TODAY.team);
		err.mockRestore();
		await expect(loadTeamNames(undefined)).resolves.toEqual([]);
	});

	it('putting a name back puts the default back', async () => {
		const db = memoryD1();
		db.raw.exec(`UPDATE teams SET name = 'Visuals' WHERE key = 'creative'`);
		await loadTeamNames(db);
		db.raw.exec(`UPDATE teams SET name = 'Creative' WHERE key = 'creative'`);
		await loadTeamNames(db);
		expect(TEAM_LABELS.creative).toBe('Creative');
		expect(room('creative')).toBe('Creative team');
	});

	it('the migration is safe to apply twice, adds no duplicate rows and touches no other table', () => {
		const db = memoryD1();
		const sql = readFileSync('migrations/0237_teams.sql', 'utf8');
		const other = (name: string) =>
			(db.raw.prepare(`SELECT count(*) AS n FROM ${name}`).get() as { n: number }).n;
		const before = [other('documents'), other('jobs')];
		db.raw.exec(sql);
		expect(other('teams')).toBe(4);
		expect([other('documents'), other('jobs')]).toEqual(before);
		const v = db.raw.prepare(`SELECT v FROM data_version WHERE name = 'teams'`).get() as {
			v: number;
		};
		expect(v.v).toBeGreaterThan(1);
	});

	it('creates only the teams table and its stamp, and rebuilds nothing', () => {
		const sql = readFileSync('migrations/0237_teams.sql', 'utf8')
			.split('\n')
			.filter((l) => !l.trimStart().startsWith('--'))
			.join('\n');
		expect(sql.match(/\b(ALTER|DROP|DELETE)\b|(?<!DO )\bUPDATE\b/gi)).toBeNull();
		expect([...sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => m[1])).toEqual([
			'teams'
		]);
		expect([...sql.matchAll(/INSERT (?:OR IGNORE )?INTO (\w+)/g)].map((m) => m[1])).toEqual([
			'teams',
			'data_version'
		]);
	});
});
