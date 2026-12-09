// Real Better Auth over node:sqlite running the real migrations: the emailed-link flow,
// the Roster check at each step, and the viewer (rota name + role) the hooks put on locals.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { buildAuth, SHARED_HEADER, wantsShared, type Auth } from './auth';
import { resolveViewer } from './viewer';

const ORIGIN = 'https://hub.example';

let db: ReturnType<typeof memoryD1>;
let auth: Auth;
let sent: { email: string; url: string }[];

const count = (sql: string) => (db.raw.prepare(sql).get() as { n: number }).n;

async function seed(edit: (s: Snapshot) => void = () => {}) {
	const s = structuredClone(fixture) as Snapshot;
	s.setup.coordinators = 'Pat and Jordan';
	edit(s);
	await seedRota(db, s);
}

async function askForLink(email: string) {
	return auth.api.signInMagicLink({
		body: { email, callbackURL: '/welcome' },
		headers: new Headers({ origin: ORIGIN })
	});
}

/** Follow the emailed link like a browser and return the session cookie it sets. */
async function followLink(url: string): Promise<{ status: number; cookie: string; to: string }> {
	const res = await auth.handler(new Request(url, { redirect: 'manual' }));
	const cookie = (res.headers.getSetCookie?.() ?? [])
		.map((c) => c.split(';')[0])
		.filter((c) => c.includes('session_token'))
		.join('; ');
	return { status: res.status, cookie, to: res.headers.get('location') ?? '' };
}

beforeEach(async () => {
	db = memoryD1();
	sent = [];
	auth = buildAuth({
		database: db.raw,
		rotaDb: db,
		secret: 'test-secret-test-secret-test-secret-0000',
		origin: ORIGIN,
		send: async (email, url) => {
			sent.push({ email, url });
		}
	});
	await seed();
});

describe('emailed sign-in link', () => {
	it('sends nothing to an email that is not on the Roster, and answers the same', async () => {
		const res = await askForLink('stranger@example.com');
		expect(res).toEqual({ status: true });
		expect(sent).toEqual([]);
		expect(count(`SELECT count(*) AS n FROM audit WHERE action = 'sign-in refused'`)).toBe(1);
		expect(count(`SELECT count(*) AS n FROM "user"`)).toBe(0);
	});

	it('sends nothing to someone on the Roster who is not On rota', async () => {
		await askForLink('drew@example.com');
		expect(sent).toEqual([]);
	});

	it('sends the link to an On rota email, any case, on this origin', async () => {
		await askForLink('Sam@Example.com');
		expect(sent).toHaveLength(1);
		expect(sent[0].email).toBe('sam@example.com');
		expect(sent[0].url.startsWith(`${ORIGIN}/api/auth/magic-link/verify?token=`)).toBe(true);
	});

	it('signs in with the link, once, and names the user by rota name', async () => {
		await askForLink('sam@example.com');
		const first = await followLink(sent[0].url);
		expect(first.status).toBe(302);
		expect(first.to).toContain('/welcome');
		expect(first.cookie).toContain('session_token');
		const user = db.raw.prepare(`SELECT name, email FROM "user"`).get() as Record<string, string>;
		expect(user).toEqual({ name: 'Sam', email: 'sam@example.com' });

		const again = await followLink(sent[0].url);
		expect(again.cookie).toBe('');
	});

	it('makes no session if the person was taken off the rota after the link was sent', async () => {
		await askForLink('sam@example.com');
		await seed((s) => {
			s.people.find((p) => p.rota === 'Sam')!.status = 'Paused';
		});
		const res = await followLink(sent[0].url);
		expect(res.cookie).toBe('');
		expect(count(`SELECT count(*) AS n FROM session`)).toBe(0);
	});
});

describe('sign-in routes the hub does not use', () => {
	it('refuses a direct POST to the magic-link route, so the bot check and limits cannot be skipped', async () => {
		const res = await auth.handler(
			new Request(`${ORIGIN}/api/auth/sign-in/magic-link`, {
				method: 'POST',
				headers: { origin: ORIGIN, 'content-type': 'application/json' },
				body: JSON.stringify({ email: 'sam@example.com', callbackURL: '/my' })
			})
		);
		expect(res.status).toBe(404);
		expect(sent).toEqual([]);
	});

	it('still sends the link through the hub server call', async () => {
		await askForLink('sam@example.com');
		expect(sent).toHaveLength(1);
	});
});

describe('passkeys', () => {
	it('marks a passkey sign-in shared when the shared-computer tick is sent', () => {
		const headers = new Headers({ [SHARED_HEADER]: '1' });
		expect(wantsShared({ path: '/passkey/verify-authentication', headers })).toBe(true);
		expect(wantsShared({ path: '/passkey/verify-authentication', headers: new Headers() })).toBe(
			false
		);
	});

	it('asks the device to check it is really the person (face, fingerprint or PIN)', () => {
		const plugin = (auth.options.plugins ?? []).find((p) => p.id === 'passkey') as unknown as {
			options?: { authenticatorSelection?: { userVerification?: string } };
		};
		expect(plugin?.options?.authenticatorSelection?.userVerification).toBe('required');
	});
});

describe('resolveViewer', () => {
	async function signIn(email: string) {
		await askForLink(email);
		const { cookie } = await followLink(sent.at(-1)!.url);
		return new Headers({ cookie });
	}

	it('is null with no session', async () => {
		expect(await resolveViewer(auth, db, new Headers(), '')).toBeNull();
	});

	it('gives volunteers, leaders and admins their roles from data', async () => {
		const lee = await signIn('lee@example.com');
		expect(await resolveViewer(auth, db, lee, '')).toMatchObject({
			rota: 'Lee',
			role: 'volunteer'
		});
		const pat = await signIn('pat@example.com');
		expect((await resolveViewer(auth, db, pat, ''))?.role).toBe('coordinator');
		expect((await resolveViewer(auth, db, lee, 'lee@example.com'))?.role).toBe('admin');
	});

	it('drops the session at once when the person leaves the rota', async () => {
		const sam = await signIn('sam@example.com');
		expect(await resolveViewer(auth, db, sam, '')).not.toBeNull();
		await seed((s) => {
			s.people.find((p) => p.rota === 'Sam')!.status = 'Left';
		});
		expect(await resolveViewer(auth, db, sam, '')).toBeNull();
	});

	it('keeps sessions for months', async () => {
		await signIn('sam@example.com');
		const row = db.raw.prepare(`SELECT expiresAt FROM session`).get() as { expiresAt: string };
		const days = (new Date(row.expiresAt).getTime() - Date.now()) / 86_400_000;
		expect(days).toBeGreaterThan(170);
	});
});
