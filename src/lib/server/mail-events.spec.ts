// Delivery tracking: the signature is checked before any write, only hard bounces and spam
// complaints count, an address finds its person, a complaint stops non-essential email until a
// leader clears it, and a new address on the Roster clears it. Placeholder names and addresses.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Person, Snapshot } from '../rota-types';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	clearProblem,
	handleMailEvents,
	hasComplaint,
	liveProblems,
	personForAddress,
	problemsForQueue
} from './mail-events';
import { sendToMember, startRun, type MemberMailEnv, type Outgoing } from './member-mail';

const KEY_BYTES = Buffer.from('k'.repeat(32));
const SECRET = 'whsec_' + KEY_BYTES.toString('base64');
const NOW = Date.UTC(2026, 11, 9, 19);

async function sigFor(id: string, ts: string, body: string, secret = SECRET) {
	const k = await crypto.subtle.importKey(
		'raw',
		Buffer.from(secret.replace(/^whsec_/, ''), 'base64'),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${id}.${ts}.${body}`));
	return 'v1,' + Buffer.from(sig).toString('base64');
}

const person = (rota: string, extra: Partial<Person> = {}): Person => ({
	...(structuredClone((fixture as unknown as Snapshot).people[0]) as Person),
	rota,
	full: `${rota} Example`,
	email: `${rota.toLowerCase()}@example.org`,
	guardian: '',
	...extra
});

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people = [person('Sam'), person('Alex', { email: '', guardian: 'parent@example.org' })];
	await upsertSnapshot(db, snap);
});

const post = async (
	body: unknown,
	opts: { secret?: string; sign?: boolean; env?: { MAIL_EVENTS_SECRET?: string } } = {}
) => {
	const text = JSON.stringify(body);
	const headers = new Headers({ 'content-type': 'application/json' });
	if (opts.sign !== false) {
		headers.set('svix-id', 'msg_1');
		headers.set('svix-timestamp', String(Math.floor(NOW / 1000)));
		headers.set(
			'svix-signature',
			await sigFor('msg_1', String(Math.floor(NOW / 1000)), text, opts.secret)
		);
	}
	const env = { DB: db as unknown as D1Database, MAIL_EVENTS_SECRET: SECRET, ...opts.env };
	return handleMailEvents(
		env,
		new Request('https://hub.test/api/mail-events', { method: 'POST', headers, body: text }),
		NOW
	);
};

const bounced = (to: string[], type = 'Permanent') => ({
	type: 'email.bounced',
	data: { email_id: 'e1', to, subject: 'Hello', bounce: { type, subType: 'General' } }
});
const complained = (to: string[]) => ({ type: 'email.complained', data: { email_id: 'e2', to } });
const rows = async () =>
	(await db.prepare('SELECT * FROM mail_problems').all()).results as Record<string, unknown>[];

describe('the mail events endpoint', () => {
	it('refuses an unsigned, wrongly signed or stale post and writes nothing', async () => {
		expect((await post(bounced(['sam@example.org']), { sign: false })).status).toBe(401);
		expect(
			(
				await post(bounced(['sam@example.org']), {
					secret: 'whsec_' + Buffer.from('z'.repeat(32)).toString('base64')
				})
			).status
		).toBe(401);
		expect(await rows()).toHaveLength(0);
	});

	it('is a 404 with no secret, before reading anything', async () => {
		expect(
			(await post(bounced(['sam@example.org']), { env: { MAIL_EVENTS_SECRET: '' } })).status
		).toBe(404);
		expect(await rows()).toHaveLength(0);
	});

	it('does not touch D1 until the signature is good', async () => {
		const prepare = vi.fn();
		const res = await handleMailEvents(
			{ DB: { prepare } as unknown as D1Database, MAIL_EVENTS_SECRET: SECRET },
			new Request('https://hub.test/api/mail-events', { method: 'POST', body: '{}' }),
			NOW
		);
		expect(res.status).toBe(401);
		expect(prepare).not.toHaveBeenCalled();
	});

	it('records a hard bounce for the person, keeping no address', async () => {
		const res = await post(bounced(['Sam@Example.org']));
		expect(res.status).toBe(200);
		const r = await rows();
		expect(r).toHaveLength(1);
		expect(r[0]).toMatchObject({ person: 'sam', kind: 'bounced', cleared_at: null });
		expect(JSON.stringify(r)).not.toContain('example.org');
	});

	it('ignores soft bounces, other events and unknown addresses with a 200', async () => {
		expect((await post(bounced(['sam@example.org'], 'Transient'))).status).toBe(200);
		expect(
			(await post({ type: 'email.delivered', data: { to: ['sam@example.org'] } })).status
		).toBe(200);
		expect((await post(complained(['nobody@example.org']))).status).toBe(200);
		expect(await rows()).toHaveLength(0);
	});

	it('finds a child by their guardian address', async () => {
		await post(complained(['parent@example.org']));
		expect((await liveProblems(db as unknown as D1Database)).map((p) => p.person)).toEqual([
			'alex'
		]);
	});

	it('keeps a complaint when a bounce follows, and restarts a cleared row', async () => {
		await post(complained(['sam@example.org']));
		await post(bounced(['sam@example.org']));
		expect((await rows())[0].kind).toBe('complained');
		await clearProblem(db as unknown as D1Database, 'Sam');
		expect(await liveProblems(db as unknown as D1Database)).toEqual([]);
		await post(bounced(['sam@example.org']));
		const [r] = await rows();
		expect(r).toMatchObject({ kind: 'bounced', cleared_at: null });
	});

	it('gives the queue first names only', async () => {
		await post(bounced(['sam@example.org']));
		expect(await problemsForQueue(db as unknown as D1Database)).toEqual([
			{ person: 'sam', first: 'sam', kind: 'bounced' }
		]);
	});
});

describe('personForAddress', () => {
	it('matches exactly, ignoring case and a display name', async () => {
		const people = [person('Sam')];
		expect(personForAddress(people, 'SAM@example.org')).toBe('Sam');
		expect(personForAddress(people, 'Sam <sam@example.org>')).toBe('Sam');
		expect(personForAddress(people, 'sam@example.com')).toBeNull();
		expect(personForAddress(people, 'not an address')).toBeNull();
	});
});

describe('a complaint stops non-essential email', () => {
	const ENV = {
		MAIL_API_KEY: 'test-key-not-real',
		MAIL_FROM: 'Crestview Media <media@example.org>',
		LINK_SECRET: 'test-link-secret-not-real',
		PUBLIC_ORIGIN: 'https://hub.example.org'
	} as MemberMailEnv;
	const item = (setting: Outgoing['setting'], ref: string): Outgoing => ({
		kind: 'test-kind',
		ref,
		person: 'Sam',
		setting,
		digest: { title: 't', line: 'l', path: '/my' },
		build: () => ({ subject: 'Hi', text: 'Hi', html: '<p>Hi</p>' })
	});

	it('holds what a person can turn off, lets the rest through, until cleared', async () => {
		const fetcher = vi.fn(async () => new Response('{"id":"x"}'));
		const go = async () =>
			(await startRun(db as unknown as D1Database, ENV, new Date('2027-03-05T17:00:00Z'), {
				fetch: fetcher as unknown as typeof fetch
			}))!;
		await post(complained(['sam@example.org']));
		expect(await hasComplaint(db as unknown as D1Database, 'Sam')).toBe(true);
		expect(await sendToMember(await go(), item('sunday', 'a'))).toBe('off');
		expect(fetcher).not.toHaveBeenCalled();
		expect(await sendToMember(await go(), item(null, 'b'))).toBe('sent');
		await clearProblem(db as unknown as D1Database, 'Sam');
		expect(await sendToMember(await go(), item('sunday', 'c'))).toBe('sent');
	});

	it('does not stop email for a bounce alone', async () => {
		await post(bounced(['sam@example.org']));
		expect(await hasComplaint(db as unknown as D1Database, 'Sam')).toBe(false);
	});
});
