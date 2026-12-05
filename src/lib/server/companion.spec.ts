// The desktop companion feed over the real migrations and the fixture snapshot (placeholder names).
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db.js';
import { companionFeed, companionResponse } from './companion.js';

const TOKEN = 'test-token-not-a-real-one';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

const env = () => ({ DB: db, COMPANION_TOKEN: TOKEN, COMPANION_MEMBER: 'Pat' });
const get = (auth?: string) =>
	new Request('https://hub.test/api/companion', {
		headers: auth ? { authorization: auth } : {}
	});
const secs = (iso: string) => Math.floor(Date.parse(iso) / 1000);

function swap(id: string, fields: Record<string, string>) {
	const row = {
		id,
		person: 'Jordan',
		service_id: '2026-11-29',
		slot: 'tradSound',
		asked: '',
		status: 'open',
		created_at: '2026-11-20T00:00:00Z',
		expires_at: '2026-11-28T00:00:00Z',
		...fields
	};
	const cols = Object.keys(row);
	db.raw
		.prepare(`INSERT INTO swaps (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
		.run(...Object.values(row));
}

function enquiry(stage: string) {
	db.raw
		.prepare(
			`INSERT INTO enquiries (created_at, name, contact, job, ip_hash, stage)
			 VALUES ('2026-11-20T00:00:00Z', 'Sam', 'sam@example.com', 'sound', 'x', ?)`
		)
		.run(stage);
}

describe('companionResponse auth', () => {
	it('is a 401 with no header, a wrong token or no token configured', async () => {
		for (const [auth, token] of [
			[undefined, TOKEN],
			['Bearer wrong', TOKEN],
			[TOKEN, TOKEN],
			[`Bearer ${TOKEN}`, undefined]
		] as const) {
			const res = await companionResponse(get(auth), { ...env(), COMPANION_TOKEN: token });
			expect(res.status).toBe(401);
			expect(res.headers.get('cache-control')).toBe('no-store');
			expect(res.headers.get('access-control-allow-origin')).toBeNull();
		}
	});

	it('answers 200, no-store, no CORS, with the right token', async () => {
		const res = await companionResponse(get(`Bearer ${TOKEN}`), env());
		expect(res.status).toBe(200);
		expect(res.headers.get('cache-control')).toBe('no-store');
		expect(res.headers.get('access-control-allow-origin')).toBeNull();
	});
});

describe('companionFeed shape', () => {
	it('has exactly the five fields, numbers and a boolean, and no names', async () => {
		const res = await companionResponse(
			get(`Bearer ${TOKEN}`),
			env(),
			new Date('2026-11-21T12:00:00Z')
		);
		const body = (await res.json()) as Record<string, unknown>;
		expect(Object.keys(body).sort()).toEqual(
			['enquiriesNew', 'generatedAt', 'nextShift', 'onAir', 'swapsWaiting'].sort()
		);
		expect(body.generatedAt).toBe(secs('2026-11-21T12:00:00Z'));
		expect(typeof body.onAir).toBe('boolean');
		expect(JSON.stringify(body)).not.toMatch(/Pat|Jordan|@/);
	});
});

describe('companionFeed counts', () => {
	it('gives the start of the next job within 7 days, in Unix seconds', async () => {
		// Pat is on Traditional sound on 2026-11-22, 9:30 church time (EST, UTC-5).
		const feed = await companionFeed(db, 'Pat', new Date('2026-11-21T12:00:00Z'));
		expect(feed.nextShift).toBe(secs('2026-11-22T14:30:00Z'));
	});

	it('keeps the job while it is under way, then drops it', async () => {
		expect((await companionFeed(db, 'Pat', new Date('2026-11-22T15:00:00Z'))).nextShift).toBe(
			secs('2026-11-22T14:30:00Z')
		);
		const after = await companionFeed(db, 'Pat', new Date('2026-11-22T17:00:00Z'));
		expect(after.nextShift === null || after.nextShift > secs('2026-11-22T17:00:00Z')).toBe(true);
	});

	it('is null for nobody, an unknown member, or a job more than 7 days off', async () => {
		const now = new Date('2026-11-14T12:00:00Z');
		expect((await companionFeed(db, '', now)).nextShift).toBeNull();
		expect((await companionFeed(db, 'Nobody Here', now)).nextShift).toBeNull();
		expect((await companionFeed(db, 'Pat', now)).nextShift).toBeNull();
	});

	it('is on air only inside a live window', async () => {
		expect((await companionFeed(db, 'Pat', new Date('2026-11-22T14:45:00Z'))).onAir).toBe(true);
		expect((await companionFeed(db, 'Pat', new Date('2026-11-22T13:00:00Z'))).onAir).toBe(false);
		expect((await companionFeed(db, 'Pat', new Date('2026-11-21T14:45:00Z'))).onAir).toBe(false);
	});

	it('counts swaps asked of the member and agreed ones awaiting a leader', async () => {
		const now = new Date('2026-11-21T12:00:00Z');
		swap('a', { asked: 'Pat' }); // asked of Pat: counts
		swap('b', { asked: 'Lee', service_id: '2026-12-06' }); // asked of someone else
		swap('c', { status: 'agreed', taker: 'Robin', service_id: '2026-12-13' }); // a leader's turn
		swap('d', { asked: 'Pat', service_id: '2026-12-20', expires_at: '2026-11-21T00:00:00Z' }); // expired
		swap('e', { asked: 'Pat', service_id: '2026-12-27' }); // passed below
		swap('f', { status: 'approved', service_id: '2027-01-03' }); // settled
		db.raw.prepare(`INSERT INTO swap_passes (swap_id, person, at) VALUES ('e', 'Pat', 'x')`).run();
		expect((await companionFeed(db, 'Pat', now)).swapsWaiting).toBe(2);
		expect((await companionFeed(db, '', now)).swapsWaiting).toBe(1);
	});

	it('counts enquiries still on the new stage', async () => {
		enquiry('new');
		enquiry('new');
		enquiry('contacted');
		enquiry('closed');
		expect((await companionFeed(db, 'Pat', new Date())).enquiriesNew).toBe(2);
	});

	it('writes nothing', async () => {
		swap('x', { asked: 'Pat', expires_at: '2026-11-01T00:00:00Z' });
		const changes = () => (db.raw.prepare('SELECT total_changes() AS n').get() as { n: number }).n;
		const before = changes();
		await companionFeed(db, 'Pat', new Date('2026-11-21T12:00:00Z'));
		const row = db.raw.prepare(`SELECT status FROM swaps WHERE id = 'x'`).get() as {
			status: string;
		};
		expect(row.status).toBe('open');
		expect(changes()).toBe(before);
	});
});
