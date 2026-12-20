// Rebuild the D1 mirror and tell every open screen. Used by /api/pull (the realtime Worker's
// 5-minute cron and the pulls the hub asks for after a write).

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
	avDraftStamp,
	avStamp,
	overlayAv,
	overlayAvDraft,
	readAv,
	readAvDraft,
	seedAv,
	seedAvDraft
} from './av-rota.js';
import { leadersText, listLeaders, seedLeaders } from './av-access.js';
import { recordScheduleNotices } from './schedule-notices.js';
import { bandOn, bandStamp, overlayBand, readBand } from './band-rota.js';
import { getHubSettings } from './hub-settings.js';
import { creativeStamp, overlayCreative, readCreative, seedCreative } from './creative-rota.js';
import { fixtureSnapshot, sameData, type SheetEnv } from './sheet.js';
import type { Snapshot } from '#lib/rota-types.js';
import { withTitles } from '#lib/service-acts.js';
import { hideRetiredSeats, withoutDeleted } from '#lib/slots.js';
import { jobsStamp, readCatalog } from './catalog.js';

export interface SyncEnv extends SheetEnv {
	DB: D1Database;
	NOTIFY_SECRET?: string;
	REALTIME?: Fetcher;
	/** "fixture": an empty database (dev, CI) is seeded once from fixtures/snapshot.json. Never live. */
	ROTA_SEED?: string;
}

export interface SyncResult {
	changed: boolean;
	version: string;
	notified: boolean;
	slots?: number;
	/** True when the database was empty and nothing was seeded: there is no rota to rebuild. */
	empty?: boolean;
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
 * Rebuild the D1 mirror from the hub's rota tables, if they moved since the last write (or
 * `force`), then notify. The base is the mirror itself (`pullBase`): every field the hub owns is
 * laid over it again, and the rest (the frozen logs and pick lists the Sheet last sent) stays as
 * it is. Nothing here reads the Sheet: it is retired (docs/ROTA-MASTER-PLAN.md A9).
 */
export async function refreshMirror(
	env: SyncEnv,
	opts: { force?: boolean; who?: string; notify?: boolean } = {}
): Promise<SyncResult> {
	const snap = await pullBase(env);
	if (!snap) {
		await recordCheck(env.DB);
		return { changed: false, version: '', notified: false, empty: true };
	}
	// The mirror is rewritten when any hub table moved: the stamp names them all.
	const leaders = leadersText(await listLeaders(env.DB));
	const band = bandOn(await getHubSettings(env.DB));
	const stamp = [
		await creativeStamp(env.DB),
		await bandStamp(env.DB, band),
		await avStamp(env.DB),
		await avDraftStamp(env.DB),
		await jobsStamp(env.DB),
		leaders ? `leaders:${leaders}` : ''
	]
		.filter(Boolean)
		.join('|');
	const meta = await getMeta(env.DB);
	// Same data and the mirror already has this shape: nothing to write (see MIRROR_SHAPE).
	if (
		!opts.force &&
		sameData(meta?.version, snap.version) &&
		meta?.mirrorShape === MIRROR_SHAPE &&
		(meta?.creativeStamp ?? '') === stamp
	) {
		await recordCheck(env.DB);
		return { changed: false, version: snap.version, notified: false };
	}
	// The AV tables first (Roster, Training and pick lists), then the draft, the leaders (Setup
	// C10; an empty list never wipes the mirror's) and the Creative tables on top.
	overlayAv(snap, await readAv(env.DB), todayIso());
	const draft = await readAvDraft(env.DB);
	if (draft) overlayAvDraft(snap, draft);
	if (leaders) snap.setup.coordinators = leaders;
	overlayCreative(snap, await readCreative(env.DB));
	overlayBand(snap, await readBand(env.DB), band);
	// A retired job leaves every date after the day it was retired; the stored seats stay. So do a
	// deleted service's, and a special service is called by its title (service-acts.ts).
	const { jobs, dated = [] } = await readCatalog(env.DB);
	hideRetiredSeats([...snap.services, ...(snap.draft ?? [])], jobs);
	snap.services = withoutDeleted(snap.services, dated);
	if (snap.draft) snap.draft = withoutDeleted(snap.draft, dated);
	withTitles(snap.services, snap.draft ?? [], dated);
	const copy = await currentCopy(env.DB);
	const diff = diffSnapshot(copy, snap);
	const counts = await upsertSnapshot(env.DB, snap, stamp);
	await recordCheck(env.DB);
	// Who to tell about what changed (never throws; nothing on the very first write).
	await recordScheduleNotices(
		env.DB,
		meta ? { services: copy.services, setup: meta.setup } : null,
		snap
	);
	await audit(env.DB, opts.who ?? 'pull', 'sync', {
		version: snap.version,
		was: meta?.version ?? null,
		counts,
		services: diff.services,
		people: diff.people,
		slots: diff.slots.slice(0, 50)
	});
	// The rebuild inside a write (`pullNow`) leaves the telling to the room's pull that follows it.
	const notified = opts.notify === false ? false : await notifyRealtime(env, snap.version);
	return { changed: true, version: snap.version, notified, slots: diff.slots.length };
}

/**
 * Where a rebuild starts: the mirror. An empty database has none; with `ROTA_SEED` = `fixture`
 * (dev and CI only, never live) the hub's tables are seeded once from fixtures/snapshot.json
 * (placeholder names) and that snapshot is the base. Otherwise null: there is nothing to rebuild,
 * and a lost database comes back from a backup (docs/BACKUPS.md), never from the Sheet.
 */
export async function pullBase(env: SyncEnv, now = new Date()): Promise<Snapshot | null> {
	const snap = await snapshotFromMirror(env.DB);
	if (snap) return snap;
	if (env.ROTA_SEED !== 'fixture') return null;
	const seed = fixtureSnapshot();
	await seedAv(env.DB, seed, now);
	await seedLeaders(env.DB, seed.setup.coordinators, now);
	await seedAvDraft(env.DB, seed, now);
	await seedCreative(env.DB, seed, now);
	return seed;
}

/**
 * After a hub rota write: rebuild the mirror now, inside the request, so the next load of any
 * screen (the leader's Schedule and Needs you, the member's Sundays and away days, the Creative
 * grid) reads the new state (flow audit 2026-12-11, package 2: live, the room's pull landed
 * about 12 s after a write, and with no realtime sidecar, as in local dev, never). It does not
 * tell open screens, and a failure only logs: the write itself was already answered by
 * `callAction`. The room's pull that follows still does everything a pull does (tells open
 * screens, clears the public edge copy, cascades, mail) and heals a rebuild that raced another
 * write.
 */
export async function pullNow(env: SyncEnv, who: string): Promise<SyncResult | null> {
	if (!env.DB) return null;
	try {
		return await refreshMirror(env, { who, notify: false });
	} catch (e) {
		console.error('mirror rebuild after a write failed', e);
		return null;
	}
}

/**
 * Called after every hub rota write (the `refresh` each write path is given): rebuild the
 * mirror now (`pullNow`), then ask the realtime room to pull too. The room runs its pull in a
 * Durable Object alarm, which has minutes of wall time (waitUntil has about 30 s), retries on
 * failure, and folds a burst of writes into one pull.
 */
export async function requestPull(env: SyncEnv, force: boolean, who: string): Promise<boolean> {
	await pullNow(env, who);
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
