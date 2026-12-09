// Pull the Sheet into D1 and tell every open screen. Used by /api/hook (the Sheet's
// "changed" ping) and /api/pull (the realtime Worker's 5-minute fallback cron).

import {
	audit,
	currentCopy,
	diffSnapshot,
	getMeta,
	MIRROR_SHAPE,
	recordCheck,
	snapshotFromMirror,
	todayIso,
	upsertSnapshot
} from './db.js';
import {
	avCheck,
	avDraftCheck,
	avDraftStamp,
	avInHub,
	avStamp,
	overlayAv,
	overlayAvDraft,
	readAv,
	readAvDraft,
	type AvEnv
} from './av-rota.js';
import { leadersText, listLeaders } from './av-access.js';
import { avAccessCheck } from './av-access.js';
import { recordScheduleNotices } from './schedule-notices.js';
import {
	compareCreative,
	creativeInHub,
	creativeStamp,
	hubSince,
	importCreative,
	markHubSince,
	overlayCreative,
	readCreative,
	storeOverlap,
	type CreativeEnv
} from './creative-rota.js';
import { bodyText } from './read-capped.js';
import { pullSnapshot, sameData, verifyHook, type SheetEnv } from './sheet.js';
import type { Snapshot } from '#lib/rota-types.js';

/** The hook's body is a tiny signed ping; anything bigger is refused before it is read. */
const HOOK_MAX_BYTES = 10_000;

export interface SyncEnv extends SheetEnv, CreativeEnv, AvEnv {
	DB: D1Database;
	NOTIFY_SECRET?: string;
	REALTIME?: Fetcher;
}

export interface SyncResult {
	changed: boolean;
	version: string;
	notified: boolean;
	slots?: number;
	/** Where the pull started: the Sheet, or the mirror once the hub holds both rotas. */
	from?: 'sheet' | 'hub';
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
	const { snap, from } = await pullBase(env, opts.fetcher);
	// The Creative rota (creative-rota.ts). Off: copy the Sheet's Creative columns into the hub's
	// tables (never throws) and compare. On: compare the Sheet's frozen columns with the tables,
	// then lay the tables over the snapshot; the copy above never runs, so hub edits are safe.
	const hubCreative = creativeInHub(env);
	const hubAv = avInHub(env);
	// The mirror is rewritten when either hub rota moved, even if the Sheet has not. With the AV
	// switch off the stamp is exactly what it was before step A2.
	// The AV leaders (Setup C10) are the hub's list once the switch is on.
	const leaders = hubAv ? leadersText(await listLeaders(env.DB)) : '';
	// The Draft Rota (av-rota.ts): copied in once, on the first pull with the switch on, before
	// the stamp so the mirror is rewritten with the hub's draft straight away. Never throws.
	await avDraftCheck(env.DB, snap, hubAv);
	const stamp = [
		hubCreative ? await creativeStamp(env.DB) : '',
		hubAv ? await avStamp(env.DB) : '',
		hubAv ? await avDraftStamp(env.DB) : '',
		leaders ? `leaders:${leaders}` : ''
	]
		.filter(Boolean)
		.join('|');
	await creativeCheck(env.DB, snap, hubCreative);
	// The AV rota (av-rota.ts), before any overlay: copy and compare while dark. Never throws.
	await avCheck(env.DB, snap, hubAv);
	// Who may sign in (av-access.ts, step A4): copy Setup C10 while dark, record the switch for
	// sign-in, and compare the answer from D1 with the snapshot's (before any overlay). Never throws.
	await avAccessCheck(env.DB, snap, hubAv);
	const meta = await getMeta(env.DB);
	// Same data and the mirror already has this shape: nothing to write (see MIRROR_SHAPE).
	if (
		!opts.force &&
		sameData(meta?.version, snap.version) &&
		meta?.mirrorShape === MIRROR_SHAPE &&
		(meta?.creativeStamp ?? '') === stamp
	) {
		await recordCheck(env.DB);
		return { changed: false, version: snap.version, notified: false, from };
	}
	// On: the mirror shows the hub's Creative rota. A failure here throws, so D1 keeps the last
	// good copy rather than the Sheet's frozen columns.
	// The AV tables first (Roster, Training and pick lists), then the Creative ones on top.
	if (hubAv) overlayAv(snap, await readAv(env.DB), todayIso());
	// The draft too, once it has been copied in (the Sheet's tab is never read after that).
	const draft = hubAv ? await readAvDraft(env.DB) : null;
	if (draft) overlayAvDraft(snap, draft);
	// Every reader of Setup C10 gets the hub's list. An empty list never wipes the Sheet's.
	if (leaders) snap.setup.coordinators = leaders;
	if (hubCreative) overlayCreative(snap, await readCreative(env.DB));
	const copy = await currentCopy(env.DB);
	const diff = diffSnapshot(copy, snap);
	const counts = await upsertSnapshot(env.DB, snap, stamp);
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
	return { changed: true, version: snap.version, notified, slots: diff.slots.length, from };
}

/**
 * Where a pull starts (rota master plan A9). While the Sheet is the master, or the hub has not
 * yet taken over everything it copies (the AV and Creative `hub_since` marks and the Draft
 * Rota's one-time import), the Sheet's snapshot. Once both rotas are in the hub, the mirror
 * itself: every field the hub owns is laid over it again below, and the rest (the frozen logs,
 * pick lists, the Checklists tab the import reads) is what the Sheet last sent, so the Sheet
 * never has to answer again. `SHEET_PULL` exactly "on" fetches the Sheet anyway.
 */
export async function pullBase(
	env: SyncEnv,
	fetcher?: typeof fetch
): Promise<{ snap: Snapshot; from: 'sheet' | 'hub' }> {
	if (avInHub(env) && creativeInHub(env) && env.SHEET_PULL !== 'on') {
		const ready = await env.DB.prepare(
			`SELECT (SELECT hub_since FROM av_overlap WHERE id = 1) AS av,
			        (SELECT hub_since FROM creative_overlap WHERE id = 1) AS creative,
			        (SELECT imported_at FROM av_draft_meta WHERE id = 1) AS draft`
		).first<{ av: string | null; creative: string | null; draft: string | null }>();
		const snap =
			ready?.av && ready.creative && ready.draft ? await snapshotFromMirror(env.DB) : null;
		if (snap) return { snap, from: 'hub' };
	}
	return { snap: await pullSnapshot(env, fetcher), from: 'sheet' };
}

/**
 * The Creative rota's part of every pull. Never throws: a failure is logged and the pull goes on.
 * Off (and never on before): the idempotent import, then the comparison (normally nothing). On,
 * or ever on: the comparison only.
 */
async function creativeCheck(db: D1Database, snap: Snapshot, hubCreative: boolean) {
	try {
		// Once the hub has been the writer, the copy never runs again (even switched off), so going
		// back can never put the Sheet's frozen columns over hub edits.
		const since = await hubSince(db);
		if (hubCreative && !since) await markHubSince(db);
		if (!hubCreative && !since) await importCreative(db, snap);
		await storeOverlap(db, compareCreative(snap, await readCreative(db)));
	} catch (e) {
		console.error('[creative] import or overlap check failed', (e as Error).message);
	}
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
