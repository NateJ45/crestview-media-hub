// One-tap /go links: sign and verify, expiry, the scanner/prefetch rule, the "still holds a
// job" rule, the page-opening helper and /api/links (fixture rota, placeholder names only).
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Service, Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { handleLinks } from './go-api';
import {
	checkRow,
	defaultExpiry,
	isAutomatic,
	linksFor,
	notSwitchedOn,
	signToken,
	verifyToken,
	type GoPayload
} from './go-links';
import { openGo } from './go-pages';
import { sign } from './sheet';

const SECRET = 'test-link-secret-not-real';
const HOOK = 'test-sheet-secret-not-real';
const NOW = Date.parse('2026-11-25T15:00:00Z');
const ORIGIN = 'https://hub.example.test';
const ENV_BASE = { LINK_SECRET: SECRET, PUBLIC_ORIGIN: ORIGIN };

const payload = (over: Partial<GoPayload> = {}): GoPayload => ({
	kind: 'confirm',
	person: 'Jordan',
	service: '2026-11-29',
	exp: Math.floor(NOW / 1000) + 3600,
	...over
});

describe('sign and verify', () => {
	it('round-trips and has the documented shape', async () => {
		const token = await signToken(SECRET, payload());
		expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
		const [body] = token.split('.');
		const json = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
		expect(json).toEqual([1, 'confirm', 'Jordan', '2026-11-29', payload().exp]);
		const v = await verifyToken(SECRET, 'confirm', token, NOW);
		expect(v).toEqual({ ok: true, payload: payload() });
	});

	it('refuses a tampered payload or signature', async () => {
		const token = await signToken(SECRET, payload());
		const [body, sig] = token.split('.');
		const other = Buffer.from(
			JSON.stringify([1, 'confirm', 'Pat', '2026-11-29', payload().exp])
		).toString('base64url');
		expect(await verifyToken(SECRET, 'confirm', `${other}.${sig}`, NOW)).toEqual({
			ok: false,
			reason: 'bad_signature'
		});
		const flipped = sig.slice(0, -2) + (sig.endsWith('AA') ? 'BB' : 'AA');
		expect((await verifyToken(SECRET, 'confirm', `${body}.${flipped}`, NOW)).ok).toBe(false);
		expect(await verifyToken('another-secret', 'confirm', token, NOW)).toEqual({
			ok: false,
			reason: 'bad_signature'
		});
	});

	it('refuses garbage without throwing', async () => {
		for (const t of ['', 'x', 'a.b.c', '....', '!!.@@', 'a'.repeat(900) + '.b']) {
			expect((await verifyToken(SECRET, 'confirm', t, NOW)).ok).toBe(false);
		}
	});

	it('the kind in the path must equal the kind in the payload', async () => {
		const token = await signToken(SECRET, payload({ kind: 'confirm' }));
		expect(await verifyToken(SECRET, 'cant', token, NOW)).toEqual({
			ok: false,
			reason: 'wrong_kind'
		});
	});

	it('expires', async () => {
		const token = await signToken(SECRET, payload({ exp: Math.floor(NOW / 1000) - 1 }));
		expect(await verifyToken(SECRET, 'confirm', token, NOW)).toEqual({
			ok: false,
			reason: 'expired'
		});
	});

	it('nothing verifies without a secret', async () => {
		const token = await signToken(SECRET, payload());
		expect((await verifyToken(undefined, 'confirm', token, NOW)).ok).toBe(false);
		expect((await verifyToken('', 'confirm', token, NOW)).ok).toBe(false);
	});
});

describe('expiry', () => {
	it('is the end of the day after the service, church time (winter and summer)', () => {
		const issued = Date.parse('2026-12-01T00:00:00Z');
		// Sunday 2026-12-06: ends at midnight starting 2026-12-08 EST = 05:00Z.
		expect(defaultExpiry('2026-12-06', issued) * 1000).toBe(Date.parse('2026-12-08T05:00:00Z'));
		// Sunday 2026-06-07: EDT, midnight starting 2026-06-09 = 04:00Z.
		expect(defaultExpiry('2026-06-07', Date.parse('2026-06-01T00:00:00Z')) * 1000).toBe(
			Date.parse('2026-06-09T04:00:00Z')
		);
	});

	it('is capped at 21 days after issue', () => {
		const issued = Date.parse('2026-11-01T12:00:00Z');
		expect(defaultExpiry('2027-03-01', issued) * 1000).toBe(issued + 21 * 86_400_000);
	});
});

describe('linksFor', () => {
	it('builds absolute /go/<kind>/<token> URLs that verify', async () => {
		const urls = await linksFor(ENV_BASE, 'Jordan', '2026-11-29', ['confirm', 'sunday'], NOW);
		expect(Object.keys(urls)).toEqual(['confirm', 'sunday']);
		const m = urls.confirm!.match(/^https:\/\/hub\.example\.test\/go\/confirm\/(.+)$/);
		expect(m).not.toBeNull();
		const v = await verifyToken(SECRET, 'confirm', m![1], NOW);
		expect(v.ok && v.payload.person).toBe('Jordan');
		expect(v.ok && v.payload.exp).toBe(defaultExpiry('2026-11-29', NOW));
	});

	it('returns nothing when the secret or the address is missing', async () => {
		expect(await linksFor({ PUBLIC_ORIGIN: ORIGIN }, 'Jordan', '2026-11-29', ['confirm'])).toEqual(
			{}
		);
		expect(await linksFor({ LINK_SECRET: SECRET }, 'Jordan', '2026-11-29', ['confirm'])).toEqual(
			{}
		);
	});
});

describe('scanners and previewers', () => {
	const h = (o: Record<string, string>) => new Headers(o);
	const browser =
		'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';

	it('a person in a browser is not automatic', () => {
		expect(isAutomatic('GET', h({ 'user-agent': browser, 'sec-fetch-dest': 'document' }))).toEqual({
			automatic: false,
			why: null
		});
	});

	it('a browser-looking request with no Sec-Fetch-Dest gets the button, not a recorded yes', () => {
		// Every current browser sends it on a link click; a scanner faking a browser often does not.
		expect(isAutomatic('GET', h({ 'user-agent': browser }))).toEqual({
			automatic: true,
			why: 'fetch-dest'
		});
	});

	it.each([
		['HEAD request', 'HEAD', { 'user-agent': browser }],
		['POST', 'POST', { 'user-agent': browser }],
		['Purpose: prefetch', 'GET', { 'user-agent': browser, purpose: 'prefetch' }],
		[
			'Sec-Purpose: prefetch;prerender',
			'GET',
			{ 'user-agent': browser, 'sec-purpose': 'prefetch;prerender' }
		],
		['X-Purpose: preview', 'GET', { 'user-agent': browser, 'x-purpose': 'preview' }],
		['Sec-Fetch-Dest: empty', 'GET', { 'user-agent': browser, 'sec-fetch-dest': 'empty' }],
		['Sec-Fetch-Dest: iframe', 'GET', { 'user-agent': browser, 'sec-fetch-dest': 'iframe' }],
		['no user agent', 'GET', {}],
		['Googlebot', 'GET', { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' }],
		['Slackbot', 'GET', { 'user-agent': 'Slackbot-LinkExpanding 1.0' }],
		['WhatsApp', 'GET', { 'user-agent': 'WhatsApp/2.23.20.0' }],
		['Outlook SafeLinks', 'GET', { 'user-agent': 'Mozilla/5.0 MicrosoftPreview/2.0' }],
		['curl', 'GET', { 'user-agent': 'curl/8.4.0' }],
		['python-requests', 'GET', { 'user-agent': 'python-requests/2.31' }],
		['Proofpoint', 'GET', { 'user-agent': 'Mozilla/5.0 Proofpoint URL Defense' }],
		['GoogleImageProxy', 'GET', { 'user-agent': 'Mozilla/5.0 via ggpht.com GoogleImageProxy' }]
	])('%s is automatic', (_n, method, headers) => {
		expect(isAutomatic(method, h(headers)).automatic).toBe(true);
	});
});

describe('the fixture rota', () => {
	let db: ReturnType<typeof memoryD1>;
	beforeEach(async () => {
		db = memoryD1();
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	});
	const env = () => ({ ...ENV_BASE, DB: db as unknown as D1Database });
	const tokenFor = (kind: GoPayload['kind'], person: string, service: string, now = NOW) =>
		signToken(SECRET, {
			kind,
			person,
			service,
			exp: defaultExpiry(service.slice(0, 10), now)
		});

	describe('the still-holds-a-job rule', () => {
		const row = (over: Partial<Service> = {}): Service => ({
			id: '2026-11-29',
			date: '2026-11-29',
			special: false,
			note: '',
			slots: {
				tradStream: 'Lee',
				tradSound: '',
				tradPro: '',
				tradCamera: '—',
				contSound: '',
				contPro: ''
			},
			away: [],
			standby: 'Riley',
			learning: '',
			...over
		});
		it('needs a job, the row and a day not in the past', () => {
			expect(checkRow('confirm', row(), 'Lee', '2026-11-25').ok).toBe(true);
			expect(checkRow('confirm', row(), 'Riley', '2026-11-25')).toEqual({
				ok: false,
				reason: 'no-job'
			});
			expect(checkRow('cant', null, 'Lee', '2026-11-25')).toEqual({ ok: false, reason: 'missing' });
			expect(checkRow('checklist', row(), 'Lee', '2026-11-30')).toEqual({
				ok: false,
				reason: 'past'
			});
		});
		it('sunday only needs the row', () => {
			expect(checkRow('sunday', row(), 'Riley', '2026-11-30').ok).toBe(true);
			expect(checkRow('sunday', null, 'Riley', '2026-11-25').ok).toBe(false);
		});
	});

	describe('opening a link', () => {
		it('opens for a person who holds a job', async () => {
			const token = await tokenFor('confirm', 'Jordan', '2026-11-29');
			const o = await openGo({ env: env(), rota: null, now: NOW }, 'confirm', token);
			expect(o.state).toBe('ok');
			expect(o.viewer).toBe('none');
		});

		it('says who is signed in: same person, someone else', async () => {
			const token = await tokenFor('confirm', 'Jordan', '2026-11-29');
			expect(
				(await openGo({ env: env(), rota: 'Jordan', now: NOW }, 'confirm', token)).viewer
			).toBe('same');
			expect((await openGo({ env: env(), rota: 'Pat', now: NOW }, 'confirm', token)).viewer).toBe(
				'other'
			);
		});

		it('a tampered or expired link is "expired", never an error', async () => {
			const token = await tokenFor('confirm', 'Jordan', '2026-11-29');
			const late = Date.parse('2026-12-20T00:00:00Z');
			expect((await openGo({ env: env(), rota: null, now: late }, 'confirm', token)).state).toBe(
				'expired'
			);
			expect(
				(await openGo({ env: env(), rota: null, now: NOW }, 'confirm', token + 'x')).state
			).toBe('expired');
			expect((await openGo({ env: env(), rota: null, now: NOW }, 'cant', token)).state).toBe(
				'expired'
			);
		});

		it('says what the row says now when the person no longer holds a job', async () => {
			const token = await tokenFor('cant', 'Riley', '2026-11-29');
			const o = await openGo({ env: env(), rota: null, now: NOW }, 'cant', token);
			expect(o.state).toBe('gone');
			expect(o.state === 'gone' && o.words).toContain('not on a job');
			// Standing by is fine for the Sunday view.
			const s = await tokenFor('sunday', 'Riley', '2026-11-29');
			expect((await openGo({ env: env(), rota: null, now: NOW }, 'sunday', s)).state).toBe('ok');
		});

		it('a row in the past is gone for confirm, checklist and cant', async () => {
			const token = await tokenFor(
				'checklist',
				'Morgan',
				'2026-11-22',
				Date.parse('2026-11-15T00:00:00Z')
			);
			const o = await openGo(
				{ env: env(), rota: null, now: Date.parse('2026-11-22T20:00:00Z') + 0 },
				'checklist',
				token
			);
			// 2026-11-22 itself is still today, so it opens; the next day it is past.
			expect(o.state).toBe('ok');
			const next = await openGo(
				{ env: env(), rota: null, now: Date.parse('2026-11-23T15:00:00Z') },
				'checklist',
				token
			);
			expect(next.state).toBe('gone');
			expect(next.state === 'gone' && next.words).toBe('That Sunday has already happened.');
		});
	});

	describe('POST /api/links', () => {
		const post = async (
			body: unknown,
			opts: { type?: string; secret?: string; now?: number; raw?: string } = {}
		) => {
			const signed = await sign(opts.secret ?? HOOK, JSON.stringify(body), opts.now ?? NOW);
			return handleLinks(
				{ ...env(), SHEET_SECRET: HOOK },
				new Request('https://hub.example.test/api/links', {
					method: 'POST',
					headers: { 'content-type': opts.type ?? 'application/json' },
					body: opts.raw ?? JSON.stringify(signed)
				}),
				NOW
			);
		};
		const all = ['confirm', 'cant', 'checklist', 'sunday'];

		it('answers links for a person with a job, the sunday link for standby, {} for the rest', async () => {
			const res = await post({
				links: [
					{ person: 'Jordan', service: '2026-11-29' },
					{ person: 'Riley', service: '2026-11-29' },
					{ person: 'Sam', service: '2026-11-29' },
					{ person: 'Jordan', service: '2099-01-01' },
					{ person: 'Jordan', service: '2026-11-22' }
				],
				kinds: all
			});
			expect(res.status).toBe(200);
			const j = (await res.json()) as {
				ok: boolean;
				links: { person: string; service: string; urls: Record<string, string> }[];
			};
			expect(j.ok).toBe(true);
			expect(j.links.map((l) => Object.keys(l.urls))).toEqual([all, ['sunday'], [], [], []]);
			const url = j.links[0].urls.cant;
			expect(url.startsWith(`${ORIGIN}/go/cant/`)).toBe(true);
			const v = await verifyToken(SECRET, 'cant', url.split('/').pop()!, NOW);
			expect(v.ok && v.payload.person).toBe('Jordan');
		});

		it('only builds the kinds asked for', async () => {
			const res = await post({
				links: [{ person: 'Jordan', service: '2026-11-29' }],
				kinds: ['confirm']
			});
			const j = (await res.json()) as { links: { urls: Record<string, string> }[] };
			expect(Object.keys(j.links[0].urls)).toEqual(['confirm']);
		});

		it('refuses a bad signature, a stale timestamp, a wrong type and no secret', async () => {
			const body = { links: [{ person: 'Jordan', service: '2026-11-29' }], kinds: all };
			expect((await post(body, { secret: 'wrong' })).status).toBe(401);
			expect((await post(body, { now: NOW - 10 * 60_000 })).status).toBe(401);
			expect((await post(body, { type: 'text/plain' })).status).toBe(415);
			expect((await post(body, { raw: 'not json' })).status).toBe(400);
			const off = await handleLinks(
				{ ...env(), SHEET_SECRET: HOOK, LINK_SECRET: undefined },
				new Request('https://hub.example.test/api/links', { method: 'POST' }),
				NOW
			);
			expect(off.status).toBe(404);
		});

		it('refuses more than 100 entries and unknown kinds', async () => {
			const many = Array.from({ length: 101 }, () => ({ person: 'Jordan', service: '2026-11-29' }));
			expect((await post({ links: many, kinds: all })).status).toBe(413);
			expect(
				(await post({ links: [{ person: 'Jordan', service: '2026-11-29' }], kinds: ['admin'] }))
					.status
			).toBe(400);
		});

		it('never writes', async () => {
			const before = await (db as unknown as D1Database)
				.prepare('SELECT COUNT(*) AS n FROM audit')
				.first<{ n: number }>();
			await post({ links: [{ person: 'Jordan', service: '2026-11-29' }], kinds: all });
			const after = await (db as unknown as D1Database)
				.prepare('SELECT COUNT(*) AS n FROM audit')
				.first<{ n: number }>();
			expect(after).toEqual(before);
		});
	});
});

describe('switched off', () => {
	it('answers a plain 404 that is never cached', async () => {
		const r = notSwitchedOn();
		expect(r.status).toBe(404);
		expect(r.headers.get('cache-control')).toBe('no-store');
		expect(await r.text()).toContain('This link is not switched on yet');
	});
});
