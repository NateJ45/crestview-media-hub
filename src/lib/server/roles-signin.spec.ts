// Roles screen: when each person last signed in, from the auth tables. Times only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listPeople, upsertSnapshot } from './db';
import { grantRole, listGrants } from './role-grants';
import { rolesScreen, signInTimes } from './roles-screen';

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

async function session(email: string, id: string, updated: string) {
	await db
		.prepare(
			`INSERT OR IGNORE INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)`
		)
		.bind(`u-${id}`, id, email, updated, updated)
		.run();
	await db
		.prepare(
			`INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, userId) VALUES (?, ?, ?, ?, ?, ?)`
		)
		.bind(
			`s-${id}-${updated}`,
			'2027-01-01T00:00:00.000Z',
			`t-${id}-${updated}`,
			updated,
			updated,
			`u-${id}`
		)
		.run();
}

describe('last sign-in on the roles screen', () => {
	it('takes the newest session per account and ignores accounts with none', async () => {
		await session('sam@example.com', 'sam', '2026-11-20T10:00:00.000Z');
		await session('sam@example.com', 'sam', '2026-11-25T10:00:00.000Z');
		const times = await signInTimes(db);
		expect(times.get('sam@example.com')).toBe('2026-11-25T10:00:00.000Z');
		expect(times.has('pat@example.com')).toBe(false);
	});

	it('puts it on the Roster person and on grants, including off-rota emails', async () => {
		await session('sam@example.com', 'sam', '2026-11-25T10:00:00.000Z');
		await session('guest@example.com', 'guest', '2026-11-24T09:00:00.000Z');
		await grantRole(db, { subject: 'Sam', kind: 'rota', role: 'editor' }, 'Pat');
		await grantRole(
			db,
			{ subject: 'guest@example.com', kind: 'email', role: 'worship', name: 'Guest' },
			'Pat'
		);
		await grantRole(
			db,
			{ subject: 'new@example.com', kind: 'email', role: 'viewer', name: 'New' },
			'Pat'
		);
		const screen = rolesScreen(
			await listPeople(db),
			'Pat',
			'',
			await listGrants(db),
			await signInTimes(db)
		);
		expect(screen.people.find((p) => p.rota === 'Sam')?.lastSignIn).toBe(
			'2026-11-25T10:00:00.000Z'
		);
		expect(screen.people.find((p) => p.rota === 'Pat')?.lastSignIn).toBeNull();
		const by = (n: string) => screen.grants.find((g) => g.name === n);
		expect(by('Sam')?.lastSignIn).toBe('2026-11-25T10:00:00.000Z');
		expect(by('Guest')?.lastSignIn).toBe('2026-11-24T09:00:00.000Z');
		expect(by('New')?.lastSignIn).toBeNull();
		// Nothing but times: no device, address or session id leaves the server.
		expect(JSON.stringify(screen)).not.toMatch(/userAgent|ipAddress|s-sam|token/);
	});
});
