// Pull the Sheet into D1 and tell every open screen. Used by /api/hook (the Sheet's
// "changed" ping) and /api/pull (the realtime Worker's 5-minute fallback cron).

import {
	audit,
	currentCopy,
	diffSnapshot,
	getMeta,
	MIRROR_SHAPE,
	recordCheck,
	upsertSnapshot
} from './db.js';
import { recordScheduleNotices } from './schedule-notices.js';
import { bodyText } from './read-capped.js';
import { pullSnapshot, sameData, verifyHook, type SheetEnv } from './sheet.js';

/** The hook's body is a tiny signed ping; anything bigger is refused before it is read. */
const HOOK_MAX_BYTES = 10_000;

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

/**
 * Tell every open screen the live run changed (Live Sunday mode). Only a counter goes over the
 * wire: the sidecar's socket has no sign-in, so screens fetch the rest from /live/state.
 * Never throws: screens also poll while a run is live.
 */
export async function notifyLive(
	env: Pick<SyncEnv, 'REALTIME' | 'NOTIFY_SECRET'>,
	rev: number
): Promise<boolean> {
	if (!env.REALTIME || !env.NOTIFY_SECRET) return false;
	try {
		const res = await env.REALTIME.fetch('https://realtime/live', {
			method: 'POST',
			headers: {
				authorization: `Bearer ${env.NOTIFY_SECRET}`,
				'content-type': 'application/json'
			},
			body: JSON.stringify({ rev })
		});
		return res.ok;
	} catch (e) {
		console.error('realtime live notify failed', e);
		return false;
	}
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
	// Same data and the mirror already has this shape: nothing to write (see MIRROR_SHAPE).
	if (!opts.force && sameData(meta?.version, snap.version) && meta?.mirrorShape === MIRROR_SHAPE) {
		await recordCheck(env.DB);
		return { changed: false, version: snap.version, notified: false };
	}
	const copy = await currentCopy(env.DB);
	const diff = diffSnapshot(copy, snap);
	const counts = await upsertSnapshot(env.DB, snap);
	await recordCheck(env.DB);
	// Who to tell about what changed (never throws; nothing on the very first sync).
	await recordScheduleNotices(
		env.DB,
		meta ? { services: copy.services, setup: meta.setup } : null,
		snap
	);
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
 * Ask the realtime room to pull soon. The room runs the pull in a Durable Object alarm,
 * which has minutes of wall time (waitUntil has about 30 s, and a real snapshot takes
 * 10 to 20 s), retries on failure, and folds a burst of hooks into one pull.
 */
export async function requestPull(env: SyncEnv, force: boolean, who: string): Promise<boolean> {
	if (!env.REALTIME || !env.NOTIFY_SECRET) return false;
	try {
		const res = await env.REALTIME.fetch('https://realtime/pull', {
			method: 'POST',
			headers: {
				authorization: `Bearer ${env.NOTIFY_SECRET}`,
				'content-type': 'application/json'
			},
			body: JSON.stringify({ force, who })
		});
		return res.ok;
	} catch (e) {
		console.error('realtime pull request failed', e);
		return false;
	}
}

/**
 * Handle a POST to /api/hook. Returns 204 at once. The pull itself runs in the realtime
 * room's alarm (requestPull); only if that cannot be reached does it run here in `defer`.
 */
export async function handleHook(
	env: SyncEnv,
	request: Request,
	defer: (p: Promise<unknown>) => void,
	now = Date.now()
): Promise<Response> {
	const body = await bodyText(request, HOOK_MAX_BYTES);
	if (body === null) return new Response('Too large', { status: 413 });
	const v = await verifyHook(env.SHEET_SECRET, body, now);
	if (!v.ok) {
		// Logged, not audited: anyone can hit this URL, so refusals must not write to D1. The
		// reason stays in the log; every caller gets the same word (the script reads the status).
		console.warn('hook refused', v.reason);
		return new Response('Refused', { status: 401 });
	}
	const force = v.event.reason === 'manual';
	const who = `hook:${v.event.reason}`;
	defer(
		requestPull(env, force, who).then((queued) =>
			queued
				? undefined
				: syncFromSheet(env, { force, who }).catch((e) =>
						console.error('sync after hook failed', e)
					)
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
