// Worship people off the Roster get an account when they are added, so a leader can seat them before
// their first sign-in (docs/REFERENCE.md "Worship band rota"). Placeholder names only.
import { describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { addTeamMember } from './team-members';
import { bandGuestPicks, resolveBandPerson } from './band-rota';
import { accountId, ensureWorshipAccount } from './worship-accounts';

const SALT = 'test-salt-not-real';
const users = (db: ReturnType<typeof memoryD1>) =>
	db.raw.prepare(`SELECT id, name, email, emailVerified FROM "user"`).all() as {
		id: string;
		name: string;
		email: string;
		emailVerified: number;
	}[];

describe('worship accounts before the first sign-in', () => {
	it('makes a 32-character id like the sign-in system', () => {
		expect(accountId()).toMatch(/^[A-Za-z0-9]{32}$/);
	});

	it('adding someone to the Worship team by email makes them pickable for the band at once', async () => {
		const db = memoryD1();
		const out = await addTeamMember(
			db,
			{
				subject: 'reese@example.org',
				kind: 'email',
				team: 'worship',
				level: 'member',
				name: 'Reese Example'
			},
			'Pat'
		);
		expect(out.ok).toBe(true);
		const u = users(db);
		expect(u).toHaveLength(1);
		expect(u[0]).toMatchObject({
			name: 'Reese Example',
			email: 'reese@example.org',
			emailVerified: 0
		});
		const picks = await bandGuestPicks(db, SALT);
		expect(picks.map((p) => p.label)).toEqual(['Reese Example']);
		expect(await resolveBandPerson(db, SALT, picks[0].key)).toBe(`guest:${u[0].id}`);
	});

	it('never makes a second account or touches an existing one', async () => {
		const db = memoryD1();
		db.raw
			.prepare(
				`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES ('u-1', 'Sam Example', 'sam@example.org', 1, '2026-11-01', '2026-11-01')`
			)
			.run();
		await ensureWorshipAccount(db, 'SAM@example.org', 'Someone Else');
		await ensureWorshipAccount(db, 'new@example.org', null);
		await ensureWorshipAccount(db, 'new@example.org', 'Twice');
		expect(users(db).map((u) => [u.email, u.name])).toEqual([
			['sam@example.org', 'Sam Example'],
			['new@example.org', 'new@example.org']
		]);
	});

	it('only the Worship team gets one', async () => {
		const db = memoryD1();
		await addTeamMember(
			db,
			{
				subject: 'casey@example.org',
				kind: 'email',
				team: 'creative',
				level: 'member',
				name: 'Casey Example'
			},
			'Pat'
		);
		expect(users(db)).toHaveLength(0);
	});
});
