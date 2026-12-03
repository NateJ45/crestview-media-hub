// The Turnstile check (turnstile.ts) and the two forms it guards: Siteverify is faked, nothing
// leaves the machine. Placeholder people only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	SIGNIN_PROBLEM,
	TRY_REFUSED,
	TRY_UNREACHABLE,
	expectedHostnames,
	turnstileOn,
	turnstileSiteKey,
	verifyTurnstile,
	type TurnstileEnv
} from './turnstile';

const ON: TurnstileEnv = {
	TURNSTILE_SECRET: 'test-secret',
	TURNSTILE_SITE_KEY: 'test-site-key',
	PUBLIC_ORIGIN: 'https://hub.example',
	EXTRA_ORIGINS: 'https://old.example'
};
const url = new URL('https://hub.example/try');
const answer = (body: object, status = 200) =>
	vi.fn(async () => new Response(JSON.stringify(body), { status }));
const good = (over: object = {}) =>
	answer({ success: true, action: 'signup', hostname: 'hub.example', ...over });

describe('turnstileOn and the site key', () => {
	it('is off unless both secrets are set', () => {
		expect(turnstileOn({})).toBe(false);
		expect(turnstileOn({ TURNSTILE_SECRET: 'x' })).toBe(false);
		expect(turnstileOn({ TURNSTILE_SITE_KEY: 'x', TURNSTILE_SECRET: ' ' })).toBe(false);
		expect(turnstileSiteKey({ TURNSTILE_SITE_KEY: 'x' })).toBeNull();
		expect(turnstileSiteKey(ON)).toBe('test-site-key');
	});
	it('expects the hub addresses and the host the post came to', () => {
		expect([...expectedHostnames(ON, url)].sort()).toEqual(['hub.example', 'old.example']);
		expect(expectedHostnames(ON, new URL('http://localhost:5173/try')).has('localhost')).toBe(true);
	});
});

describe('verifyTurnstile', () => {
	const input = { token: 'tok', ip: '203.0.113.9', action: 'signup' as const, url };

	it('answers off and calls nothing while switched off', async () => {
		const f = good();
		expect(await verifyTurnstile({}, input, f)).toBe('off');
		expect(f).not.toHaveBeenCalled();
	});
	it('passes a good token, sending the IP, an idempotency key and the secret', async () => {
		const f = good();
		expect(await verifyTurnstile(ON, input, f)).toBe('ok');
		const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
		const sent = init.body as URLSearchParams;
		expect(sent.get('secret')).toBe('test-secret');
		expect(sent.get('response')).toBe('tok');
		expect(sent.get('remoteip')).toBe('203.0.113.9');
		expect(sent.get('idempotency_key')).toMatch(/^[0-9a-f-]{36}$/);
		expect(init.signal).toBeInstanceOf(AbortSignal);
	});
	it('refuses a missing or oversized token without asking Cloudflare', async () => {
		const f = good();
		expect(await verifyTurnstile(ON, { ...input, token: null }, f)).toBe('refused');
		expect(await verifyTurnstile(ON, { ...input, token: '' }, f)).toBe('refused');
		expect(await verifyTurnstile(ON, { ...input, token: 'x'.repeat(2049) }, f)).toBe('refused');
		expect(f).not.toHaveBeenCalled();
	});
	it('refuses a failed, reused, wrong-form or wrong-address token', async () => {
		expect(
			await verifyTurnstile(
				ON,
				input,
				answer({ success: false, 'error-codes': ['timeout-or-duplicate'] })
			)
		).toBe('refused');
		expect(await verifyTurnstile(ON, input, good({ action: 'signin' }))).toBe('refused');
		expect(await verifyTurnstile(ON, input, good({ hostname: 'evil.example' }))).toBe('refused');
		expect(await verifyTurnstile(ON, input, good({ hostname: undefined }))).toBe('refused');
	});
	it('says unreachable after a retry when Siteverify fails or times out', async () => {
		const down = vi.fn(async () => {
			throw new TypeError('network');
		});
		expect(await verifyTurnstile(ON, input, down)).toBe('unreachable');
		expect(down).toHaveBeenCalledTimes(2);
		expect(await verifyTurnstile(ON, input, answer({}, 502))).toBe('unreachable');
		const notJson = vi.fn(async () => new Response('<html>'));
		expect(await verifyTurnstile(ON, input, notJson)).toBe('unreachable');
	});
	it('uses the same idempotency key on the retry', async () => {
		let n = 0;
		const flaky = vi.fn(async () => {
			if (n++ === 0) throw new TypeError('network');
			return new Response(
				JSON.stringify({ success: true, action: 'signup', hostname: 'hub.example' })
			);
		});
		expect(await verifyTurnstile(ON, input, flaky)).toBe('ok');
		const keys = flaky.mock.calls.map((c) =>
			((c as unknown as [string, RequestInit])[1].body as URLSearchParams).get('idempotency_key')
		);
		expect(keys[0]).toBe(keys[1]);
	});
});

// The routes read `env` from cloudflare:workers; set the adapter's stand-in before they load.
const env: TurnstileEnv & { DB: ReturnType<typeof memoryD1>; BETTER_AUTH_SECRET: string } = {
	DB: null as never,
	BETTER_AUTH_SECRET: 'test'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const tryRoute = await import('../../routes/(public)/try/+page.server.js');
const signIn = await import('../../routes/(public)/sign-in/+page.server.js');

const post = (o: Record<string, string>, path = '/try') => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request(`https://hub.example${path}`, { method: 'POST', body: f });
};
const sam = { name: 'Sam', contact: 'sam@example.com', job: 'sound' };
const rows = async () =>
	(await env.DB.prepare('SELECT COUNT(*) AS n FROM enquiries').first<{ n: number }>())?.n ?? 0;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const run = (fn: any, request: Request) =>
	fn({
		request,
		url: new URL(request.url),
		cookies: { set: () => {}, get: () => undefined, delete: () => {} },
		getClientAddress: () => '203.0.113.9'
	});

beforeEach(() => {
	env.DB = memoryD1();
	Object.assign(env, { TURNSTILE_SECRET: 'test-secret', TURNSTILE_SITE_KEY: 'test-site-key' });
	env.PUBLIC_ORIGIN = 'https://hub.example';
});
afterEach(() => vi.unstubAllGlobals());

describe('/try with the check on', () => {
	it('stores nothing and says try again when the token is refused', async () => {
		vi.stubGlobal('fetch', answer({ success: false, 'error-codes': ['invalid-input-response'] }));
		const r = await run(tryRoute.actions.default, post({ ...sam, 'cf-turnstile-response': 'bad' }));
		expect(r.status).toBe(400);
		expect(r.data.problem).toBe(TRY_REFUSED);
		expect(r.data.values.name).toBe('Sam');
		expect(await rows()).toBe(0);
	});
	it('stores nothing when there is no token at all (a script, or scripts off)', async () => {
		const f = good();
		vi.stubGlobal('fetch', f);
		const r = await run(tryRoute.actions.default, post(sam));
		expect(r.data.problem).toBe(TRY_REFUSED);
		expect(f).not.toHaveBeenCalled();
		expect(await rows()).toBe(0);
	});
	it('fails closed when Siteverify cannot be reached', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => {
				throw new TypeError('network');
			})
		);
		const r = await run(tryRoute.actions.default, post({ ...sam, 'cf-turnstile-response': 'tok' }));
		expect(r.status).toBe(503);
		expect(r.data.problem).toBe(TRY_UNREACHABLE);
		expect(await rows()).toBe(0);
	});
	it('stores the enquiry when the token is good', async () => {
		vi.stubGlobal('fetch', good());
		try {
			await run(tryRoute.actions.default, post({ ...sam, 'cf-turnstile-response': 'tok' }));
			expect.unreachable();
		} catch (e) {
			expect(isRedirect(e) && e.location).toBe('/try/thanks?job=sound');
		}
		expect(await rows()).toBe(1);
	});
	it('needs no token while the check is off (local dev, CI)', async () => {
		delete env.TURNSTILE_SECRET;
		try {
			await run(tryRoute.actions.default, post(sam));
			expect.unreachable();
		} catch (e) {
			expect(isRedirect(e) && e.location).toBe('/try/thanks?job=sound');
		}
		expect(await rows()).toBe(1);
	});
});

describe('/sign-in with the check on', () => {
	it('refuses with the same words as any other problem sending the code', async () => {
		vi.stubGlobal('fetch', answer({ success: false }));
		const r = await run(
			signIn.actions.default,
			post({ email: 'pat@example.com', next: '/my', 'cf-turnstile-response': 'bad' }, '/sign-in')
		);
		expect(r.data.problem).toBe(SIGNIN_PROBLEM);
		expect(r.data.problem).toBe('Something went wrong on our side. Please try again in a minute.');
		expect(r.data.email).toBe('pat@example.com');
	});
	it('refuses a token made for the sign-up form', async () => {
		vi.stubGlobal('fetch', good({ action: 'signup' }));
		const r = await run(
			signIn.actions.default,
			post({ email: 'pat@example.com', 'cf-turnstile-response': 'tok' }, '/sign-in')
		);
		expect(r.data.problem).toBe(SIGNIN_PROBLEM);
	});
});
