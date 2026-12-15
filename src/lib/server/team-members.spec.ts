// team_members over the real migrations (node:sqlite): archive style, audited, no AV lead,
// and the per-request inputs.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	addTeamMember,
	archiveTeamMember,
	changeTeamLevel,
	listTeamMembers,
	teamInputsFor,
	teamRowsFor
} from './team-members';
import { accessByEmail } from './sign-in-access';
import { teamsFor } from '#lib/teams.js';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});
const auditActions = () =>
	(db.raw.prepare(`SELECT action FROM audit ORDER BY id`).all() as { action: string }[]).map(
		(r) => r.action
	);

describe('team_members', () => {
	it('adds, lists, changes level and archives, each audited, never deleting', async () => {
		const added = await addTeamMember(
			db,
			{ subject: 'Sam', kind: 'rota', team: 'creative', level: 'member' },
			'Pat'
		);
		expect(added.ok).toBe(true);
		const id = added.ok ? added.member.id : 0;
		expect(await teamRowsFor(db, { rota: 'sam', email: 'x@example.com' })).toEqual([
			{ team: 'creative', level: 'member' }
		]);
		expect((await changeTeamLevel(db, id, 'lead', 'Pat')).ok).toBe(true);
		expect((await listTeamMembers(db, 'creative'))[0].level).toBe('lead');
		expect(await archiveTeamMember(db, id, 'Pat')).toBe(true);
		expect(await archiveTeamMember(db, id, 'Pat')).toBe(false);
		expect(await listTeamMembers(db)).toEqual([]);
		const row = db.raw.prepare(`SELECT * FROM team_members`).all() as Record<string, unknown>[];
		expect(row).toHaveLength(1);
		expect(row[0].revoked_by).toBe('Pat');
		expect(auditActions()).toEqual(['team.add', 'team.level', 'team.archive']);
	});

	it('refuses an AV lead in code (the table stores AV leaders since slice 5), and one live row per person and team', async () => {
		expect(
			await addTeamMember(db, { subject: 'Sam', kind: 'rota', team: 'av', level: 'lead' }, 'Pat')
		).toEqual({ ok: false, reason: 'bad-level' });
		expect(
			await addTeamMember(
				db,
				{ subject: 'Sam', kind: 'rota', team: 'nope', level: 'member' },
				'Pat'
			)
		).toEqual({ ok: false, reason: 'bad-team' });
		// Slice 5 (migration 0240): the table no longer refuses it, because the AV leaders are stored
		// there (av-access.ts); only addTeamMember refuses, so the Roles screen never makes one.
		expect(() =>
			db.raw
				.prepare(
					`INSERT INTO team_members (subject, kind, team, level, granted_by, granted_at) VALUES ('zed','rota','av','lead','x','now')`
				)
				.run()
		).not.toThrow();
		const ok = await addTeamMember(
			db,
			{ subject: 'Sam', kind: 'rota', team: 'av', level: 'member' },
			'Pat'
		);
		expect(ok.ok).toBe(true);
		expect(
			await addTeamMember(db, { subject: 'sam', kind: 'rota', team: 'av', level: 'member' }, 'Pat')
		).toEqual({ ok: false, reason: 'exists' });
		if (ok.ok)
			expect(await changeTeamLevel(db, ok.member.id, 'lead', 'Pat')).toEqual({
				ok: false,
				reason: 'bad-level'
			});
	});

	it('matches email rows by email only and keeps the address out of the audit', async () => {
		await addTeamMember(
			db,
			{
				subject: 'Jordan@Example.com',
				kind: 'email',
				team: 'worship',
				level: 'member',
				name: 'Jordan'
			},
			'Pat'
		);
		expect(
			await teamRowsFor(db, { rota: 'jordan@example.com', email: 'other@example.com' })
		).toEqual([]);
		expect(await teamRowsFor(db, { rota: '', email: 'jordan@example.com' })).toHaveLength(1);
		const a = (db.raw.prepare(`SELECT detail FROM audit`).get() as { detail: string }).detail;
		expect(a).not.toContain('@');
		const access = await accessByEmail(db, 'jordan@example.com', '');
		expect(access?.name).toBe('Jordan');
		expect(access?.roles).toEqual(['guest', 'worship:member']);
	});

	it('survives a rota sync-free read of derived inputs, and never throws on a broken db', async () => {
		db.raw.exec(
			`INSERT INTO training (name, camera, sound, pro, stream, note, sort) VALUES ('Sam','','Trained','','','',1)`
		);
		db.raw.exec(
			`INSERT INTO services (id, date, special, note, trad_sound, sort) VALUES ('a','2026-12-06',0,'','Sam',1), ('b','2025-01-05',0,'','Sam',2)`
		);
		const inp = await teamInputsFor(db, { rota: 'Sam', email: 'sam@example.com' }, '2026-12-02');
		expect(inp.training?.sound).toBe('Trained');
		expect(inp.services.map((s) => s.date)).toEqual(['2026-12-06']);
		expect(teamsFor({ ...inp, rota: 'Sam', today: '2026-12-02' }).map((m) => m.team)).toEqual([
			'av'
		]);
		// The Training tab is keyed by full name for most people: the same rule as the Academy
		// (full name first, then rota name), so the row is found either way.
		db.raw.exec(
			`INSERT INTO people (rota, full, status, sort) VALUES ('Lee', 'Lee Example', 'On rota', 1);
			 INSERT INTO training (name, camera, sound, pro, stream, note, photo, video, sort)
			 VALUES ('lee example ','','','','','','Trained','',2), ('Lee','','Trained','','','','','',3)`
		);
		const lee = await teamInputsFor(db, { rota: 'Lee', email: '' }, '2026-12-02');
		expect(lee.training).toMatchObject({ photo: 'Trained', sound: '' });
		expect(teamsFor({ ...lee, rota: 'Lee', today: '2026-12-02' }).map((m) => m.team)).toEqual([
			'creative'
		]);
		const broken = {
			prepare: () => {
				throw new Error('boom');
			}
		} as unknown as D1Database;
		expect(await teamInputsFor(broken, { rota: 'Sam', email: 'x' }, '2026-12-02')).toEqual({
			stored: [],
			training: null,
			services: [],
			creativeRota: false,
			bandRota: false
		});
	});

	it('reads Roster "Creative rota" into the inputs, and a Creative rota person off the AV rota is Creative', async () => {
		db.raw.exec(
			`INSERT INTO people (rota, full, status, email, creative_rota, sort) VALUES ('Pat','Pat Example','Not on rota','pat@example.com',1,1), ('Sam','Sam Example','On rota','sam@example.com',0,2)`
		);
		db.raw.exec(
			`INSERT INTO av_people (rota, full, status, email, changed_at, changed_by) VALUES ('Pat','Pat Example','Not on rota','pat@example.com','2026-11-01T00:00:00Z','test'), ('Sam','Sam Example','On rota','sam@example.com','2026-11-01T00:00:00Z','test')`
		);
		const pat = await teamInputsFor(db, { rota: 'Pat', email: 'pat@example.com' }, '2026-12-02');
		expect(pat.creativeRota).toBe(true);
		expect(teamsFor({ ...pat, rota: 'Pat', today: '2026-12-02' }).map((m) => m.team)).toEqual([
			'creative'
		]);
		const sam = await teamInputsFor(db, { rota: 'Sam', email: 'sam@example.com' }, '2026-12-02');
		expect(sam.creativeRota).toBe(false);
		// The sign-in rule: Pat is Not on rota but on the Creative rota, so she may sign in.
		const access = await accessByEmail(db, 'pat@example.com', '');
		expect(access?.role).toBe('volunteer');
		expect(access?.roles).toContain('creative:member');
	});
});
