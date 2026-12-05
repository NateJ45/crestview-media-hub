// The 6-digit code and the shared-computer option, on real Better Auth over node:sqlite and
// the real migrations: good, wrong, expired and reused codes, the lockout, the limits, the
// shared session (cookie and server side), and the emailed link still working beside it.
import { beforeEach, describe, expect, it } from 'vitest';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import type { getRequestEvent } from '$app/server';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { buildAuth, SHARED_SECONDS, type Auth } from './auth';
import { requestSignIn, verifyCode, cleanCode, decodePending, encodePending } from './signin-code';
import { LIMITS } from './signin-limits';
import { resolveViewer } from './viewer';

const ORIGIN = 'https://hub.example';

let db: ReturnType<typeof memoryD1>;
let auth: Auth;
let sent: { email: string; url: string; code?: string }[];
/** Cookies the server-side calls set, as the SvelteKit event would receive them. */
let jar: { name: string; value: string; opts: Record<string, unknown> }[];

const count = (sql: string) => (db.raw.prepare(sql).get() as { n: number }).n;
const deps = (ip = '203.0.113.7') => ({
	auth,
	db,
	ip,
	headers: new Headers({ origin: ORIGIN })
});

async function ask(email: string, shared = false, ip?: string) {
	return requestSignIn(deps(ip), { email, next: '/my', shared });
}
const lastCode = () => sent.at(-1)!.code!;
const wrongOf = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

function sessionCookie() {
	return jar.filter((c) => c.name.endsWith('session_token')).at(-1);
}

beforeEach(async () => {
	db = memoryD1();
	sent = [];
	jar = [];
	const fakeEvent = {
		cookies: {
			set: (name: string, value: string, opts: Record<string, unknown>) =>
				jar.push({ name, value, opts })
		}
	};
	auth = buildAuth({
		database: db.raw,
		rotaDb: db,
		secret: 'test-secret-test-secret-test-secret-0000',
		origin: ORIGIN,
		send: async (email, url, code) => {
			sent.push({ email, url, code });
		},
		cookiePlugin: sveltekitCookies((() => fakeEvent) as unknown as typeof getRequestEvent)
	});
	const s = structuredClone(fixture) as Snapshot;
	s.setup.coordinators = 'Pat and Jordan';
	await upsertSnapshot(db, s);
});

describe('one email with a link and a code', () => {
	it('sends a single email carrying both, and stores the code hashed', async () => {
		expect(await ask('Sam@Example.com')).toEqual({ ok: true });
		expect(sent).toHaveLength(1);
		expect(sent[0].url).toContain('/api/auth/magic-link/verify?token=');
		expect(lastCode()).toMatch(/^\d{6}$/);
		const rows = db.raw
			.prepare(`SELECT value FROM verification WHERE identifier LIKE 'sign-in-otp-%'`)
			.all() as { value: string }[];
		expect(rows).toHaveLength(1);
		expect(rows[0].value).not.toContain(lastCode());
	});

	it('answers the same for an email that is not on the rota, and sends nothing', async () => {
		expect(await ask('stranger@example.com')).toEqual({ ok: true });
		expect(sent).toEqual([]);
		expect(
			count(`SELECT count(*) AS n FROM verification WHERE identifier LIKE 'sign-in-otp-%'`)
		).toBe(0);
	});
});

describe('typing the code', () => {
	it('signs in with the right code and names the user by rota name', async () => {
		await ask('sam@example.com');
		const r = await verifyCode(deps(), {
			email: 'sam@example.com',
			code: lastCode(),
			shared: false
		});
		expect(r.ok).toBe(true);
		const user = db.raw.prepare(`SELECT name FROM "user"`).get() as { name: string };
		expect(user.name).toBe('Sam');
		expect(sessionCookie()?.opts.maxAge).toBeGreaterThan(60 * 60 * 24 * 170);
	});

	it('accepts a pasted code with a space or dash in it', async () => {
		expect(cleanCode(' 123 456 ')).toBe('123456');
		await ask('sam@example.com');
		const spaced = `${lastCode().slice(0, 3)} ${lastCode().slice(3)}`;
		const r = await verifyCode(deps(), { email: 'sam@example.com', code: spaced, shared: false });
		expect(r.ok).toBe(true);
	});

	it('says "6 numbers" for a short code without using a try', async () => {
		await ask('sam@example.com');
		const r = await verifyCode(deps(), { email: 'sam@example.com', code: '123', shared: false });
		expect(r).toEqual({ ok: false, problem: 'format' });
		const ok = await verifyCode(deps(), {
			email: 'sam@example.com',
			code: lastCode(),
			shared: false
		});
		expect(ok.ok).toBe(true);
	});

	it('refuses a wrong code and still takes the right one after it', async () => {
		await ask('sam@example.com');
		const bad = await verifyCode(deps(), {
			email: 'sam@example.com',
			code: wrongOf(lastCode()),
			shared: false
		});
		expect(bad).toEqual({ ok: false, problem: 'wrong' });
		expect(count(`SELECT count(*) AS n FROM session`)).toBe(0);
		const good = await verifyCode(deps(), {
			email: 'sam@example.com',
			code: lastCode(),
			shared: false
		});
		expect(good.ok).toBe(true);
	});

	it('refuses an expired code', async () => {
		await ask('sam@example.com');
		db.raw
			.prepare(`UPDATE verification SET expiresAt = ? WHERE identifier LIKE 'sign-in-otp-%'`)
			.run(new Date(Date.now() - 1000).toISOString());
		const r = await verifyCode(deps(), {
			email: 'sam@example.com',
			code: lastCode(),
			shared: false
		});
		expect(r).toEqual({ ok: false, problem: 'wrong' });
		expect(count(`SELECT count(*) AS n FROM session`)).toBe(0);
	});

	it('works once only', async () => {
		await ask('sam@example.com');
		const code = lastCode();
		expect((await verifyCode(deps(), { email: 'sam@example.com', code, shared: false })).ok).toBe(
			true
		);
		const again = await verifyCode(deps(), { email: 'sam@example.com', code, shared: false });
		expect(again).toEqual({ ok: false, problem: 'wrong' });
		expect(count(`SELECT count(*) AS n FROM session`)).toBe(1);
	});

	it('stops the old code when a newer email is sent', async () => {
		await ask('sam@example.com');
		const old = lastCode();
		await ask('sam@example.com');
		expect(sent).toHaveLength(2);
		if (old !== lastCode()) {
			const r = await verifyCode(deps(), { email: 'sam@example.com', code: old, shared: false });
			expect(r).toEqual({ ok: false, problem: 'wrong' });
		}
		const r2 = await verifyCode(deps(), {
			email: 'sam@example.com',
			code: lastCode(),
			shared: false
		});
		expect(r2.ok).toBe(true);
	});

	it('locks the code after 5 wrong tries, even for the right code, until a new email', async () => {
		await ask('sam@example.com');
		const right = lastCode();
		const results = [];
		for (let i = 0; i < 5; i++) {
			results.push(
				(
					await verifyCode(deps(), {
						email: 'sam@example.com',
						code: wrongOf(right),
						shared: false
					})
				).ok === false
			);
		}
		expect(results.every(Boolean)).toBe(true);
		const r = await verifyCode(deps(), { email: 'sam@example.com', code: right, shared: false });
		expect(r).toEqual({ ok: false, problem: 'locked' });
		expect(count(`SELECT count(*) AS n FROM session`)).toBe(0);

		await ask('sam@example.com');
		const fresh = await verifyCode(deps(), {
			email: 'sam@example.com',
			code: lastCode(),
			shared: false
		});
		expect(fresh.ok).toBe(true);
	});

	it('caps wrong codes per address per hour, even across new emails', async () => {
		const max = LIMITS.wrongPerEmailHour.max;
		let wrongs = 0;
		while (wrongs < max) {
			await ask('sam@example.com');
			for (let i = 0; i < LIMITS.wrongPerEmail.max && wrongs < max; i++, wrongs++) {
				await verifyCode(deps(), {
					email: 'sam@example.com',
					code: wrongOf(lastCode()),
					shared: false
				});
			}
		}
		await ask('sam@example.com');
		const r = await verifyCode(deps(), {
			email: 'sam@example.com',
			code: lastCode(),
			shared: false
		});
		expect(r).toEqual({ ok: false, problem: 'locked' });
		expect(count(`SELECT count(*) AS n FROM session`)).toBe(0);
	});

	it('locks after 5 tries for an email that is not on the rota too (same answers)', async () => {
		await ask('stranger@example.com');
		const answers = [];
		for (let i = 0; i < 6; i++) {
			const r = await verifyCode(deps(), {
				email: 'stranger@example.com',
				code: '123456',
				shared: false
			});
			answers.push(r.ok ? 'ok' : r.problem);
		}
		expect(answers).toEqual(['wrong', 'wrong', 'wrong', 'wrong', 'locked', 'locked']);
	});

	it('makes no session if the person left the rota after the email', async () => {
		await ask('sam@example.com');
		const s = structuredClone(fixture) as Snapshot;
		s.people.find((p) => p.rota === 'Sam')!.status = 'Paused';
		await upsertSnapshot(db, s);
		const r = await verifyCode(deps(), {
			email: 'sam@example.com',
			code: lastCode(),
			shared: false
		});
		expect(r.ok).toBe(false);
		expect(count(`SELECT count(*) AS n FROM session`)).toBe(0);
	});
});

describe('limits', () => {
	it('limits codes typed from one network', async () => {
		await ask('sam@example.com');
		const ip = '198.51.100.9';
		let last;
		for (let i = 0; i <= LIMITS.codePerIp.max; i++) {
			last = await verifyCode(deps(ip), {
				email: `nobody${i}@example.com`,
				code: '000000',
				shared: false
			});
		}
		expect(last).toEqual({ ok: false, problem: 'limited' });
		const other = await verifyCode(deps(), {
			email: 'sam@example.com',
			code: lastCode(),
			shared: false
		});
		expect(other.ok).toBe(true);
	});

	it('limits sign-in emails asked for from one network', async () => {
		const ip = '198.51.100.10';
		let last;
		for (let i = 0; i <= LIMITS.sendPerIp.max; i++)
			last = await ask(`n${i}@example.com`, false, ip);
		expect(last).toEqual({ ok: false, problem: 'limited' });
	});

	it('sends at most 5 emails an hour to one address, answering the same', async () => {
		const answers = [];
		for (let i = 0; i < 7; i++)
			answers.push((await ask('sam@example.com', false, `10.0.0.${i}`)).ok);
		expect(answers.every(Boolean)).toBe(true);
		expect(sent).toHaveLength(LIMITS.sendPerEmail.max);
		expect(count(`SELECT count(*) AS n FROM audit WHERE action = 'sign-in email limited'`)).toBe(2);
	});

	it('keeps the public code routes switched off', async () => {
		for (const path of ['/sign-in/email-otp', '/email-otp/send-verification-otp']) {
			const res = await auth.handler(
				new Request(`${ORIGIN}/api/auth${path}`, {
					method: 'POST',
					headers: { 'content-type': 'application/json', origin: ORIGIN },
					body: JSON.stringify({ email: 'sam@example.com', otp: '123456', type: 'sign-in' })
				})
			);
			expect(res.status).toBe(404);
		}
	});
});

describe('the sign-in email is sent in the background', () => {
	it('answers before the email goes, the same for any address', async () => {
		const pending: Promise<unknown>[] = [];
		let release = () => {};
		const gate = new Promise<void>((r) => (release = r));
		auth = buildAuth({
			database: db.raw,
			rotaDb: db,
			secret: 'test-secret-test-secret-test-secret-0000',
			origin: ORIGIN,
			background: (p) => void pending.push(p),
			send: async (email, url, code) => {
				await gate;
				sent.push({ email, url, code });
			}
		});
		expect(await ask('sam@example.com')).toEqual({ ok: true });
		expect(sent).toHaveLength(0);
		release();
		await Promise.all(pending);
		expect(sent).toHaveLength(1);
	});
});

describe('shared computer', () => {
	it('code: a browser-session cookie and a server session of at most 12 hours', async () => {
		await ask('sam@example.com', true);
		const r = await verifyCode(deps(), {
			email: 'sam@example.com',
			code: lastCode(),
			shared: true
		});
		expect(r.ok).toBe(true);
		const c = sessionCookie()!;
		expect(c.opts.maxAge).toBeUndefined();
		expect(c.opts.expires).toBeUndefined();
		expect(jar.filter((x) => x.name.endsWith('session_token'))).toHaveLength(1);
		expect(jar.some((x) => x.name.endsWith('dont_remember'))).toBe(true);
		const row = db.raw.prepare(`SELECT shared, expiresAt FROM session`).get() as {
			shared: number;
			expiresAt: string;
		};
		expect(row.shared).toBe(1);
		const hours = (new Date(row.expiresAt).getTime() - Date.now()) / 3_600_000;
		expect(hours).toBeGreaterThan(11.9);
		expect(hours).toBeLessThanOrEqual(SHARED_SECONDS / 3600);
	});

	it('code without the tick: the usual 180 days, not shared', async () => {
		await ask('sam@example.com');
		await verifyCode(deps(), { email: 'sam@example.com', code: lastCode(), shared: false });
		const row = db.raw.prepare(`SELECT shared FROM session`).get() as { shared: number | null };
		expect(Boolean(row.shared)).toBe(false);
		expect(jar.some((x) => x.name.endsWith('dont_remember'))).toBe(false);
	});

	async function followLink(url: string) {
		const res = await auth.handler(new Request(url, { redirect: 'manual' }));
		return res.headers.getSetCookie().filter((c) => c.includes('session_token'));
	}

	it('link: still signs in, with a long cookie normally', async () => {
		await ask('sam@example.com');
		const cookies = await followLink(sent[0].url);
		expect(cookies).toHaveLength(1);
		expect(cookies[0]).toMatch(/Max-Age=\d{7,}/);
	});

	it('link with the tick: one browser-session cookie, shared session row', async () => {
		await ask('sam@example.com', true);
		const cookies = await followLink(sent[0].url);
		expect(cookies).toHaveLength(1);
		expect(cookies[0]).not.toMatch(/Max-Age|Expires/i);
		const row = db.raw.prepare(`SELECT shared FROM session`).get() as { shared: number };
		expect(row.shared).toBe(1);
	});

	async function signedInHeaders(shared: boolean) {
		await ask('sam@example.com', shared);
		const [cookie] = await followLink(sent.at(-1)!.url);
		return new Headers({ cookie: cookie.split(';')[0], origin: ORIGIN });
	}

	it('the viewer knows the session is shared', async () => {
		const h = await signedInHeaders(true);
		expect(await resolveViewer(auth, db, h, '')).toMatchObject({ rota: 'Sam', shared: true });
	});

	it('a shared session is over after 12 hours, whatever its row says', async () => {
		const h = await signedInHeaders(true);
		const old = new Date(Date.now() - (SHARED_SECONDS + 60) * 1000).toISOString();
		db.raw
			.prepare(`UPDATE session SET createdAt = ?, expiresAt = ?`)
			.run(old, new Date(Date.now() + 86_400_000).toISOString());
		expect(await resolveViewer(auth, db, h, '')).toBeNull();
	});

	it('refuses passkey set-up on a shared session, allows it otherwise', async () => {
		const ask = (h: Headers) =>
			auth.handler(
				new Request(`${ORIGIN}/api/auth/passkey/generate-register-options`, { headers: h })
			);
		expect((await ask(await signedInHeaders(true))).status).toBe(403);
		expect((await ask(await signedInHeaders(false))).status).toBe(200);
	});
});

describe('the code screen cookie', () => {
	it('round-trips and refuses junk', () => {
		const p = { email: 'sam@example.com', next: '/my', shared: true };
		expect(decodePending(encodePending(p))).toEqual(p);
		expect(decodePending('not json')).toBeNull();
		expect(decodePending(JSON.stringify({ email: 42 }))).toBeNull();
		expect(decodePending(undefined)).toBeNull();
	});
});
