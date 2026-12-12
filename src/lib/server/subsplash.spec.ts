// The Subsplash feed against a fake reader and the real migrations: off means no read and nothing
// on /watch, a read replaces the rows, a bad read keeps the last good ones, and the webhook never
// writes before its signature checks out. Placeholder titles and example addresses only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { watchPage } from '#lib/content/pages/watch.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { loadPublicLive } from './public-live';
import { loadSubsplash, refreshSubsplash, REFRESH_EVERY_MS, subsplashStatus } from './subsplash';
import { readFromSubsplash, WEBHOOK_SCHEME, type SubsplashReader } from './subsplash-api';
import { handleSubsplashWebhook, signatureMatches } from './subsplash-webhook';

const KEYS = {
	SUBSPLASH_CLIENT_ID: 'test-id',
	SUBSPLASH_CLIENT_SECRET: 'test-secret',
	SUBSPLASH_WEBHOOK_SECRET: 'test-hook-secret'
};
const NOW = new Date('2026-12-04T12:00:00Z');
const sermon = (n: number) => ({
	id: `s${n}`,
	title: `Placeholder sermon ${n}`,
	date: `2026-11-${String(n).padStart(2, '0')}`,
	thumb: `https://images.subsplash.com/p${n}.jpg`,
	href: `https://subsplash.com/u/example/media/mi/s${n}`
});
const live = { id: 'l1', title: 'Sunday worship', startsAt: '2026-12-06T14:00:00.000Z' };

function fakeReader(answer: Awaited<ReturnType<SubsplashReader>>) {
	const calls: unknown[] = [];
	const read: SubsplashReader = async (env) => {
		calls.push(env);
		return answer;
	};
	return { read, calls };
}

async function feed(db: D1Database, on: boolean) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, subsplashFeed: on }, 'test', 'Sam');
}

const count = async (db: D1Database, table: string) =>
	(await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n;

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('refreshSubsplash', () => {
	it('reads nothing and writes nothing while off (no keys, or the setting off)', async () => {
		const f = fakeReader({ ok: true, sermons: [sermon(1)], live: [] });
		await feed(db, true);
		expect(await refreshSubsplash(db, {}, { now: NOW, read: f.read })).toEqual({
			ran: false,
			why: 'off'
		});
		await feed(db, false);
		expect(await refreshSubsplash(db, KEYS, { now: NOW, read: f.read })).toEqual({
			ran: false,
			why: 'off'
		});
		expect(f.calls).toHaveLength(0);
		expect(await count(db, 'subsplash_items')).toBe(0);
		expect(await count(db, 'subsplash_state')).toBe(0);
	});

	it('stores the cleaned sermons and live times, then waits 15 minutes', async () => {
		await feed(db, true);
		const f = fakeReader({
			ok: true,
			sermons: [sermon(2), sermon(9), { ...sermon(3), href: 'https://evil.test/' }],
			live: [live, { id: 'past', title: 'Old', startsAt: '2026-11-30T14:00:00Z' }]
		});
		expect(await refreshSubsplash(db, KEYS, { now: NOW, read: f.read })).toEqual({
			ran: true,
			ok: true,
			sermons: 2,
			live: 1
		});
		const soon = new Date(NOW.getTime() + REFRESH_EVERY_MS - 1000);
		expect(await refreshSubsplash(db, KEYS, { now: soon, read: f.read })).toEqual({
			ran: false,
			why: 'recent'
		});
		expect((await refreshSubsplash(db, KEYS, { now: soon, read: f.read, force: true })).ran).toBe(
			true
		);
		expect(f.calls).toHaveLength(2);
		const got = await loadSubsplash(db, KEYS, NOW);
		expect(got?.sermons.map((s) => s.id)).toEqual(['s9', 's2']);
		expect(got?.next).toEqual(live);
		expect((await subsplashStatus(db, KEYS)).okAt).toBe(soon.toISOString());
	});

	it('keeps the last good rows when a read fails or nothing passes the checks', async () => {
		await feed(db, true);
		await refreshSubsplash(db, KEYS, {
			now: NOW,
			read: fakeReader({ ok: true, sermons: [sermon(1)], live: [] }).read
		});
		const later = new Date(NOW.getTime() + REFRESH_EVERY_MS);
		const bad = await refreshSubsplash(db, KEYS, {
			now: later,
			read: fakeReader({ ok: true, sermons: [{ id: 'x', title: 'y' } as never], live: [] }).read
		});
		expect(bad).toEqual({ ran: true, ok: false, problem: 'unreadable' });
		const thrown = await refreshSubsplash(db, KEYS, {
			now: new Date(later.getTime() + REFRESH_EVERY_MS),
			read: async () => {
				throw new Error('boom');
			}
		});
		expect(thrown).toEqual({ ran: true, ok: false, problem: 'error' });
		expect((await loadSubsplash(db, KEYS, NOW))?.sermons.map((s) => s.id)).toEqual(['s1']);
		expect((await subsplashStatus(db, KEYS)).problem).toBe('error');
	});

	it('says plainly that the real reader is not written yet (the API documents are gated)', async () => {
		await feed(db, true);
		expect(await readFromSubsplash(KEYS, fetch)).toEqual({
			ok: false,
			problem: 'reader-not-built'
		});
		expect(await refreshSubsplash(db, KEYS, { now: NOW })).toEqual({
			ran: true,
			ok: false,
			problem: 'reader-not-built'
		});
		expect(await loadSubsplash(db, KEYS, NOW)).toBeUndefined();
	});
});

describe('/watch', () => {
	it('gets no Subsplash data while off, so the page draws as before', async () => {
		await feed(db, true);
		await refreshSubsplash(db, KEYS, {
			now: NOW,
			read: fakeReader({ ok: true, sermons: [sermon(1)], live: [] }).read
		});
		const blocks = watchPage().blocks;
		// The live stage carries the recent services (step 8 of the public lift), so it asks for the feed.
		expect(blocks.some((b) => b.type === 'liveStage')).toBe(true);
		const on = await loadPublicLive(db, blocks, '2026-12-04', { subsplash: KEYS, now: NOW });
		expect(on.subsplash?.sermons).toHaveLength(1);
		// No env passed (every other page), the keys gone, or the setting off: nothing.
		expect((await loadPublicLive(db, blocks, '2026-12-04')).subsplash).toBeUndefined();
		expect(
			(await loadPublicLive(db, blocks, '2026-12-04', { subsplash: {}, now: NOW })).subsplash
		).toBeUndefined();
		await feed(db, false);
		expect(
			(await loadPublicLive(db, blocks, '2026-12-04', { subsplash: KEYS, now: NOW })).subsplash
		).toBeUndefined();
	});

	it('only reads: a page load never writes to D1', async () => {
		await feed(db, true);
		const before = db.statementsRun;
		const spy = vi.spyOn(db, 'batch');
		await loadPublicLive(db, watchPage().blocks, '2026-12-04', { subsplash: KEYS, now: NOW });
		expect(spy).not.toHaveBeenCalled();
		const writes = db.raw.prepare(`SELECT COUNT(*) AS n FROM subsplash_state`).get() as {
			n: number;
		};
		expect(writes.n).toBe(0);
		expect(db.statementsRun).toBeGreaterThanOrEqual(before);
	});
});

describe('the webhook', () => {
	const scheme = { header: 'x-test-signature', encoding: 'hex' as const, prefix: 'sha256=' };
	async function sign(body: string, secret = KEYS.SUBSPLASH_WEBHOOK_SECRET) {
		const key = await crypto.subtle.importKey(
			'raw',
			new TextEncoder().encode(secret),
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign']
		);
		const mac = new Uint8Array(
			await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body))
		);
		return 'sha256=' + [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
	}
	const req = (body: string, sig?: string) =>
		new Request('https://hub.example.test/api/subsplash', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...(sig ? { 'x-test-signature': sig } : {}) },
			body
		});

	it('has no signing scheme until the webhook reference is read, and refuses everything', async () => {
		expect(WEBHOOK_SCHEME).toBeNull();
		await feed(db, true);
		const deferred: unknown[] = [];
		const body = '{"event":"test"}';
		const r = await handleSubsplashWebhook(db, KEYS, req(body, await sign(body)), (p) =>
			deferred.push(p)
		);
		expect(r.status).toBe(401);
		expect(deferred).toHaveLength(0);
	});

	it('is a 404 while off', async () => {
		await feed(db, false);
		const r = await handleSubsplashWebhook(db, KEYS, req('{}'), () => {}, scheme);
		expect(r.status).toBe(404);
		await feed(db, true);
		const noSecret = { ...KEYS, SUBSPLASH_WEBHOOK_SECRET: '' };
		expect((await handleSubsplashWebhook(db, noSecret, req('{}'), () => {}, scheme)).status).toBe(
			404
		);
	});

	it('verifies before any write, then reads Subsplash again', async () => {
		await feed(db, true);
		const body = '{"event":"media_item.updated"}';
		const deferred: Promise<unknown>[] = [];
		const defer = (p: Promise<unknown>) => deferred.push(p);
		for (const sig of [
			undefined,
			'sha256=00',
			await sign(body, 'wrong'),
			await sign('{"other":1}')
		]) {
			expect((await handleSubsplashWebhook(db, KEYS, req(body, sig), defer, scheme)).status).toBe(
				401
			);
		}
		expect(deferred).toHaveLength(0);
		expect(await count(db, 'subsplash_state')).toBe(0);
		const ok = await handleSubsplashWebhook(db, KEYS, req(body, await sign(body)), defer, scheme);
		expect(ok.status).toBe(204);
		expect(deferred).toHaveLength(1);
		await deferred[0];
		// The real reader is not written yet, so the forced read records that, and nothing else.
		expect((await subsplashStatus(db, KEYS)).problem).toBe('reader-not-built');
		expect(await count(db, 'subsplash_items')).toBe(0);
	});

	it('refuses a body over the cap', async () => {
		await feed(db, true);
		const big = 'x'.repeat(70_000);
		expect(
			(await handleSubsplashWebhook(db, KEYS, req(big, await sign(big)), () => {}, scheme)).status
		).toBe(413);
	});

	it('compares base64 signatures too, and never a malformed one', async () => {
		const b64 = { header: 'x', encoding: 'base64' as const };
		const hex = (await sign('hi')).slice('sha256='.length);
		const raw = Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16)));
		const asB64 = btoa(String.fromCharCode(...raw));
		expect(await signatureMatches(b64, KEYS.SUBSPLASH_WEBHOOK_SECRET, 'hi', asB64)).toBe(true);
		expect(await signatureMatches(b64, KEYS.SUBSPLASH_WEBHOOK_SECRET, 'hi', '!!')).toBe(false);
		expect(await signatureMatches(null, KEYS.SUBSPLASH_WEBHOOK_SECRET, 'hi', asB64)).toBe(false);
		expect(await signatureMatches(b64, undefined, 'hi', asB64)).toBe(false);
	});
});
