// "Signed in on" over the real migrations: only the person's own live sessions, the current one
// first, and nothing but a device name and dates (no token, no address).
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { listDevices } from './devices';

const CHROME_WIN =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const SAFARI_IPHONE =
	'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
	const t = '2026-11-01T10:00:00.000Z';
	db.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)`
		)
		.run('u1', 'Pat', 'pat@example.com', t, t);
	db.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)`
		)
		.run('u2', 'Sam', 'sam@example.com', t, t);
	const add = db.raw.prepare(
		`INSERT INTO "session" (id, expiresAt, token, createdAt, updatedAt, ipAddress, userAgent, userId) VALUES (?, ?, ?, ?, ?, '203.0.113.9', ?, ?)`
	);
	add.run(
		's1',
		'2026-12-30T00:00:00.000Z',
		'tok1',
		t,
		'2026-11-20T09:00:00.000Z',
		CHROME_WIN,
		'u1'
	);
	add.run(
		's2',
		'2026-12-30T00:00:00.000Z',
		'tok2',
		t,
		'2026-11-21T09:00:00.000Z',
		SAFARI_IPHONE,
		'u1'
	);
	add.run('s3', '2026-11-02T00:00:00.000Z', 'tok3', t, t, CHROME_WIN, 'u1');
	add.run('s4', '2026-12-30T00:00:00.000Z', 'tok4', t, t, CHROME_WIN, 'u2');
});

describe('listDevices', () => {
	it('lists only live sessions of this person, the current one first', async () => {
		const list = await listDevices(db, 'u1', 's1', new Date('2026-11-22T12:00:00.000Z'));
		expect(list.map((d) => [d.id, d.name, d.current])).toEqual([
			['s1', 'Chrome on Windows', true],
			['s2', 'Safari on iPhone', false]
		]);
		expect(list[1].lastSeen).toBe('2026-11-21T09:00:00.000Z');
	});

	it('never carries the token or the address', async () => {
		const list = await listDevices(db, 'u1', null, new Date('2026-11-22T12:00:00.000Z'));
		const text = JSON.stringify(list);
		expect(text).not.toContain('tok');
		expect(text).not.toContain('203.0.113');
	});
});
