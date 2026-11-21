// Pull the Sheet into D1 and tell every open screen. Used by /api/hook (the Sheet's
// "changed" ping) and /api/pull (the realtime Worker's 5-minute fallback cron).

import { audit, currentCopy, diffSnapshot, getMeta, upsertSnapshot } from './db.js';
import { pullSnapshot, sameData, verifyHook, type SheetEnv } from './sheet.js';

export interface SyncEnv extends SheetEnv {
	DB: D1Database;
	NOTIFY_SECRET?: string;
	REALTIME?: Fetcher;
}

export interface SyncResult {
	changed: boolean;
	version: string;
	notified: boolean;
	slots?: number;
}

/** Tell the realtime room a new version is in D1. Never throws. */
export async function notifyRealtime(env: SyncEnv, version: string): Promise<boolean> {
	if (!env.REALTIME || !env.NOTIFY_SECRET) return false;
	try {
		const res = await env.REALTIME.fetch('https://realtime/notify', {
			method: 'POST',
			headers: {
				authorization: `Bearer ${env.NOTIFY_SECRET}`,
				'content-type': 'application/json'
			},
			body: JSON.stringify({ version })
		});
		return res.ok;
	} catch (e) {
		console.error('realtime notify failed', e);
		return false;
	}
}

/**
 * Pull a snapshot and write it to D1 if its version is new (or `force`), then notify.
 * A snapshot with an unknown contract throws ContractError and D1 keeps the last good copy.
 */
export async function syncFromSheet(
	env: SyncEnv,
	opts: { force?: boolean; who?: string; fetcher?: typeof fetch } = {}
): Promise<SyncResult> {
	const snap = await pullSnapshot(env, opts.fetcher);
	const meta = await getMeta(env.DB);
	if (!opts.force && sameData(meta?.version, snap.version)) {
		return { changed: false, version: snap.version, notified: false };
	}
	const diff = diffSnapshot(await currentCopy(env.DB), snap);
	const counts = await upsertSnapshot(env.DB, snap);
	await audit(env.DB, opts.who ?? 'sheet', 'sync', {
		version: snap.version,
		was: meta?.version ?? null,
		counts,
		services: diff.services,
		people: diff.people,
		slots: diff.slots.slice(0, 50)
	});
	const notified = await notifyRealtime(env, snap.version);
	return { changed: true, version: snap.version, notified, slots: diff.slots.length };
}

/**
 * Handle a POST to /api/hook. Returns the response at once; the pull runs in
 * `defer` (waitUntil) so the Apps Script call is never held up by D1.
 */
export async function handleHook(
	env: SyncEnv,
	request: Request,
	defer: (p: Promise<unknown>) => void,
	now = Date.now()
): Promise<Response> {
	const body = await request.text();
	if (body.length > 10_000) return new Response('Too large', { status: 413 });
	const v = await verifyHook(env.SHEET_SECRET, body, now);
	if (!v.ok) {
		// Logged, not audited: anyone can hit this URL, so refusals must not write to D1.
		console.warn('hook refused', v.reason);
		return new Response(v.reason, { status: 401 });
	}
	defer(
		syncFromSheet(env, { force: v.event.reason === 'manual', who: `hook:${v.event.reason}` }).catch(
			(e) => console.error('sync after hook failed', e)
		)
	);
	return new Response(null, { status: 204 });
}

/** Constant-time compare of a bearer token against the expected secret. */
export async function bearerMatches(header: string | null, secret: string | undefined) {
	if (!secret || !header?.startsWith('Bearer ')) return false;
	const enc = new TextEncoder();
	const [a, b] = await Promise.all([
		crypto.subtle.digest('SHA-256', enc.encode(header.slice(7))),
		crypto.subtle.digest('SHA-256', enc.encode(secret))
	]);
	const x = new Uint8Array(a);
	const y = new Uint8Array(b);
	let diff = 0;
	for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
	return diff === 0;
}
