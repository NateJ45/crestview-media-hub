// "Stop these emails": the signed token, the store, and that nothing is ever deleted.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	isStopped,
	oneClickLink,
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
		const t = await signStopToken(SECRET, ' Sam Example ', 'week');
		expect(await verifyStopToken(SECRET, t)).toEqual({ person: 'sam example', kind: 'week' });
	});
	it('refuses another secret, a changed body, a go-link domain and no secret', async () => {
		const t = await signStopToken(SECRET, 'Sam', 'sunday');
		expect(await verifyStopToken('other-secret', t)).toBeNull();
		const forged =
			(await signStopToken(SECRET, 'Pat', 'sunday')).split('.')[0] + '.' + t.split('.')[1];
		expect(await verifyStopToken(SECRET, forged)).toBeNull();
		expect(await verifyStopToken(undefined, t)).toBeNull();
		expect(await verifyStopToken(SECRET, 'x'.repeat(700))).toBeNull();
		expect(await verifyStopToken(SECRET, 'not-a-token')).toBeNull();
	});
	it('makes a link only with a secret and an https hub address', async () => {
		expect(await stopLink({}, 'https://hub.example.org', 'Sam', 'sunday')).toBeUndefined();
		expect(await stopLink({ LINK_SECRET: SECRET }, 'http://x', 'Sam', 'sunday')).toBeUndefined();
		expect(
			await stopLink({ LINK_SECRET: SECRET }, 'https://hub.example.org', 'Sam', 'sunday')
		).toMatch(/^https:\/\/hub\.example\.org\/go\/stop\/[\w-]+\.[\w-]+$/);
	});
});

describe('old links and one-click', () => {
	it('reads a token sent before the settings existed as its setting', async () => {
		const t = await signStopToken(SECRET, 'Sam', 'friday' as never);
		expect(await verifyStopToken(SECRET, t)).toEqual({ person: 'sam', kind: 'sunday' });
		const unknown = await signStopToken(SECRET, 'Sam', 'everything' as never);
		expect(await verifyStopToken(SECRET, unknown)).toBeNull();
	});
	it('puts the same token on the sidecar, only with a wss address', () => {
		const page = 'https://hub.example.org/go/stop/ab.cd';
		expect(oneClickLink({ REALTIME_URL: 'wss://live.example.org/ws' }, page)).toBe(
			'https://live.example.org/unsubscribe/ab.cd'
		);
		expect(oneClickLink({}, page)).toBeUndefined();
		expect(oneClickLink({ REALTIME_URL: 'wss://live.example.org/ws' }, undefined)).toBeUndefined();
	});
});

describe('the store', () => {
	it('stops and starts one kind, keeping the row', async () => {
		await setStopped(db, 'Sam', 'sunday', true);
		expect(await isStopped(db, 'sam', 'sunday')).toBe(true);
		expect(await isStopped(db, 'Sam', 'week')).toBe(false);
		expect([...(await stoppedFor(db, 'sunday'))]).toEqual(['sam']);
		await setStopped(db, 'Sam', 'sunday', false);
		expect(await isStopped(db, 'Sam', 'sunday')).toBe(false);
		const rows = db.raw.prepare(`SELECT person, choice FROM email_prefs`).all();
		expect(rows).toHaveLength(1);
		await setStopped(db, 'Sam', 'sunday', true);
		expect(await isStopped(db, 'Sam', 'sunday')).toBe(true);
	});
});
