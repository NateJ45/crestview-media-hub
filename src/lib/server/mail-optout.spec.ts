// "Stop these emails": the signed token, the store, and that nothing is ever deleted.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	isStopped,
	setStopped,
	signStopToken,
	stopLink,
	stoppedFor,
	verifyStopToken
} from './mail-optout';

const SECRET = 'test-link-secret-not-real';
let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('the stop token', () => {
	it('round-trips the person (lower case) and the kind', async () => {
		const t = await signStopToken(SECRET, ' Sam Example ', 'shoot-week');
		expect(await verifyStopToken(SECRET, t)).toEqual({ person: 'sam example', kind: 'shoot-week' });
	});
	it('refuses another secret, a changed body, a go-link domain and no secret', async () => {
		const t = await signStopToken(SECRET, 'Sam', 'friday');
		expect(await verifyStopToken('other-secret', t)).toBeNull();
		const forged =
			(await signStopToken(SECRET, 'Pat', 'friday')).split('.')[0] + '.' + t.split('.')[1];
		expect(await verifyStopToken(SECRET, forged)).toBeNull();
		expect(await verifyStopToken(undefined, t)).toBeNull();
		expect(await verifyStopToken(SECRET, 'x'.repeat(700))).toBeNull();
		expect(await verifyStopToken(SECRET, 'not-a-token')).toBeNull();
	});
	it('makes a link only with a secret and an https hub address', async () => {
		expect(await stopLink({}, 'https://hub.example.org', 'Sam', 'friday')).toBeUndefined();
		expect(await stopLink({ LINK_SECRET: SECRET }, 'http://x', 'Sam', 'friday')).toBeUndefined();
		expect(
			await stopLink({ LINK_SECRET: SECRET }, 'https://hub.example.org', 'Sam', 'friday')
		).toMatch(/^https:\/\/hub\.example\.org\/go\/stop\/[\w-]+\.[\w-]+$/);
	});
});

describe('the store', () => {
	it('stops and starts one kind, keeping the row', async () => {
		await setStopped(db, 'Sam', 'friday', true);
		expect(await isStopped(db, 'sam', 'friday')).toBe(true);
		expect(await isStopped(db, 'Sam', 'shoot-week')).toBe(false);
		expect([...(await stoppedFor(db, 'friday'))]).toEqual(['sam']);
		await setStopped(db, 'Sam', 'friday', false);
		expect(await isStopped(db, 'Sam', 'friday')).toBe(false);
		const rows = db.raw.prepare(`SELECT person, undone_at FROM mail_optouts`).all() as {
			person: string;
			undone_at: string | null;
		}[];
		expect(rows).toHaveLength(1);
		expect(rows[0].undone_at).not.toBeNull();
		await setStopped(db, 'Sam', 'friday', true);
		expect(await isStopped(db, 'Sam', 'friday')).toBe(true);
	});
});
