// Signed client for the rota Sheet's Apps Script web app (docs/sheet-contract.md).
//
// sig = hex(HMAC_SHA256(secret, ts + "." + payload)). The key is the secret string's
// UTF-8 bytes, exactly as Apps Script's Utilities.computeHmacSha256Signature(value, key)
// uses a string key: the hex secret is NOT decoded to bytes first.

import fixture from '../../../fixtures/snapshot.json';
import {
	CONTRACT,
	CREATIVE_SLOT_KEYS,
	type Action,
	type ActionResult,
	type SheetTrainingJobKey,
	type Snapshot
} from '#lib/rota-types.js';
import { avInHub, hubAvAction } from './av-rota.js';
import { cantMakeItSplit, creativeInHub, hubCreativeAction } from './creative-rota.js';

/** Reject a signed message whose ts is further than this from now. */
export const MAX_SKEW_MS = 300_000;

export interface SheetEnv {
	SHEET_SECRET: string;
	/** The Apps Script web app's /exec URL. Unset means use fixtures/snapshot.json. */
	SHEET_URL?: string;
	/** "on": the Creative rota lives in the hub (creative-rota.ts); its writes never reach the Sheet. */
	CREATIVE_IN_HUB?: string;
	/** "on": the AV rota lives in the hub (av-rota.ts); its writes never reach the Sheet (step A2). */
	AV_IN_HUB?: string;
	/** "on": the pull fetches the Sheet again even when the hub holds both rotas (sync.ts `pullBase`). */
	SHEET_PULL?: string;
	/** The hub's database, for those Creative and AV writes. Without it every action goes to the Sheet. */
	DB?: D1Database;
}

export interface Signed {
	ts: string;
	payload: string;
	sig: string;
}

const enc = new TextEncoder();

async function hmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
	return crypto.subtle.importKey(
		'raw',
		enc.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		[usage]
	);
}

function toHex(buf: ArrayBuffer): string {
	return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
	if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) return null;
	const out = new Uint8Array(hex.length / 2);
	for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	return out;
}

/** Lowercase hex HMAC-SHA256 of message under the secret's UTF-8 bytes. */
export async function hmacHex(secret: string, message: string): Promise<string> {
	const key = await hmacKey(secret, 'sign');
	return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

/** Sign a payload string: { ts, payload, sig }. */
export async function sign(secret: string, payload: string, now = Date.now()): Promise<Signed> {
	const ts = String(now);
	return { ts, payload, sig: await hmacHex(secret, `${ts}.${payload}`) };
}

export type VerifyFailure = 'malformed' | 'expired' | 'bad_signature';
export type VerifyResult = { ok: true; payload: unknown } | { ok: false; reason: VerifyFailure };

/**
 * Check a signed message. The compare is constant-time (crypto.subtle.verify).
 * On success the payload is returned parsed.
 */
export async function verify(
	secret: string,
	msg: unknown,
	now = Date.now()
): Promise<VerifyResult> {
	if (!secret) return { ok: false, reason: 'bad_signature' };
	if (typeof msg !== 'object' || msg === null) return { ok: false, reason: 'malformed' };
	const { ts, payload, sig } = msg as Record<string, unknown>;
	if (typeof ts !== 'string' || typeof payload !== 'string' || typeof sig !== 'string') {
		return { ok: false, reason: 'malformed' };
	}
	if (!/^\d{1,16}$/.test(ts)) return { ok: false, reason: 'malformed' };
	if (Math.abs(now - Number(ts)) > MAX_SKEW_MS) return { ok: false, reason: 'expired' };
	const sigBytes = fromHex(sig);
	if (!sigBytes || sigBytes.length !== 32) return { ok: false, reason: 'bad_signature' };
	const key = await hmacKey(secret, 'verify');
	const good = await crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(`${ts}.${payload}`));
	if (!good) return { ok: false, reason: 'bad_signature' };
	try {
		return { ok: true, payload: JSON.parse(payload) };
	} catch {
		return { ok: false, reason: 'malformed' };
	}
}

export interface HookEvent {
	event: 'changed';
	reason: 'onEdit' | 'form' | 'action' | 'manual';
	version: string;
}

const HOOK_REASONS = new Set(['onEdit', 'form', 'action', 'manual']);

/** Verify the body of a POST to /api/hook (raw text) and return the event. */
export async function verifyHook(
	secret: string,
	body: string,
	now = Date.now()
): Promise<{ ok: true; event: HookEvent } | { ok: false; reason: VerifyFailure }> {
	let msg: unknown;
	try {
		msg = JSON.parse(body);
	} catch {
		return { ok: false, reason: 'malformed' };
	}
	const v = await verify(secret, msg, now);
	if (!v.ok) return v;
	const p = v.payload as Record<string, unknown> | null;
	if (
		!p ||
		p.event !== 'changed' ||
		typeof p.reason !== 'string' ||
		!HOOK_REASONS.has(p.reason) ||
		typeof p.version !== 'string'
	) {
		return { ok: false, reason: 'malformed' };
	}
	return { ok: true, event: p as unknown as HookEvent };
}

export class ContractError extends Error {
	constructor(public contract: unknown) {
		super(`Sheet sent contract ${String(contract)}, this app knows ${CONTRACT}`);
		this.name = 'ContractError';
	}
}

export class SheetError extends Error {
	constructor(
		message: string,
		public reason?: string
	) {
		super(message);
		this.name = 'SheetError';
	}
}

/** Throws ContractError unless the snapshot speaks a contract this app knows. */
export function checkContract(snap: unknown): Snapshot {
	const s = snap as Partial<Snapshot> | null;
	if (!s || typeof s !== 'object') throw new SheetError('Snapshot is not an object');
	if (s.contract !== CONTRACT) throw new ContractError(s.contract);
	if (typeof s.version !== 'string' || !Array.isArray(s.services) || !Array.isArray(s.people)) {
		throw new SheetError('Snapshot is missing version, services or people');
	}
	// Contract 1.7 (optional): an older Sheet sends neither. Anything unknown in them is dropped,
	// so a malformed list can never switch a column on.
	const out = s as Snapshot;
	const slots = Array.isArray(s.creativeSlots)
		? CREATIVE_SLOT_KEYS.filter((k) => s.creativeSlots!.includes(k))
		: [];
	if (slots.length) out.creativeSlots = slots;
	else delete out.creativeSlots;
	const jobs = Array.isArray(s.trainingJobs)
		? (['camera', 'sound', 'pro', 'stream', 'photo', 'video'] as const).filter((k) =>
				s.trainingJobs!.includes(k)
			)
		: [];
	if (jobs.length) out.trainingJobs = jobs as SheetTrainingJobKey[];
	else delete out.trainingJobs;
	// Contract 1.10 (optional): Roster S "Creative rota". An older script sends none: false.
	for (const p of out.people) {
		if (p.creativeRota !== true) delete p.creativeRota;
		// Contract 1.17: Roster D. A false is meaningful, so only a non-boolean is dropped.
		if (typeof p.getsRota !== 'boolean') delete p.getsRota;
	}
	// Contract 1.12 (optional): Roster T "Guardian". Anything but a short string is dropped.
	for (const p of out.people) {
		const g = typeof p.guardian === 'string' ? p.guardian.trim() : '';
		if (g && g.length <= 254) p.guardian = g;
		else delete p.guardian;
	}
	return out;
}

/**
 * True when two snapshot versions hold the same data. A version is "<pulledAt>#<hash>" and
 * pulledAt changes on every read, so only the hash after the last "#" is compared.
 */
export function sameData(a: string | null | undefined, b: string | null | undefined): boolean {
	if (!a || !b) return false;
	const hash = (v: string) => (v.includes('#') ? v.slice(v.lastIndexOf('#') + 1) : v);
	return hash(a) === hash(b);
}

/** True when no Apps Script URL is set and the app runs on fixtures/snapshot.json. */
export function isFake(env: SheetEnv): boolean {
	return !env.SHEET_URL;
}

/**
 * True once the script is retired (rota master plan A9, 2026-12-09): both rotas live in the hub
 * and `SHEET_PULL` is not `on`. Then the hub never calls the script's web app: `sendToSheet`
 * refuses without a request, the pull starts from the mirror (sync.ts `pullBase`), mail goes
 * only through the hub's own sender, and the Schedule check does not read the Sheet.
 * `SHEET_PULL` = `on` (the way back) opens all of it again.
 */
export function scriptRetired(env: SheetEnv): boolean {
	return avInHub(env) && creativeInHub(env) && env.SHEET_PULL !== 'on';
}

/** Fetch the whole rota from the Sheet (or the fixture), contract-checked. */
export async function pullSnapshot(
	env: SheetEnv,
	fetcher: typeof fetch = fetch
): Promise<Snapshot> {
	if (isFake(env)) return checkContract(structuredClone(fixture));
	const s = await sign(env.SHEET_SECRET, JSON.stringify({ op: 'snapshot' }));
	const url = new URL(env.SHEET_URL!);
	url.searchParams.set('ts', s.ts);
	url.searchParams.set('payload', s.payload);
	url.searchParams.set('sig', s.sig);
	const res = await fetcher(url, { redirect: 'follow' });
	if (!res.ok) throw new SheetError(`Sheet answered HTTP ${res.status}`);
	const body = (await res.json()) as Record<string, unknown>;
	if (body && body.ok === false) {
		throw new SheetError(String(body.message ?? body.reason), String(body.reason));
	}
	return checkContract(body);
}

/**
 * Send one signed action to the Sheet. Never throws: failures come back as { ok:false }.
 * With CREATIVE_IN_HUB on, Photo and Video slots, their marks and Creative rota membership are
 * answered by the hub instead (creative-rota.ts, the same guarded shape), and "I can't make it"
 * tells the Sheet only the AV jobs. With AV_IN_HUB on (rota master plan step A2), every AV
 * write (av-rota.ts `isAvAction`) is answered by the hub too, "I can't make it" and the Draft
 * Rota's cells included, and only mail still reaches the Sheet. Off, every action
 * goes to the Sheet exactly as before.
 */
export async function callAction(
	env: SheetEnv,
	action: Action,
	fetcher: typeof fetch = fetch
): Promise<ActionResult> {
	if (env.DB && avInHub(env)) {
		const db = env.DB;
		if (action.action === 'cantMakeIt')
			return creativeInHub(env)
				? cantMakeItSplit(db, action, async (a) => (await hubAvAction(db, a))!)
				: (await hubAvAction(db, action))!;
		const hub = await hubAvAction(db, action);
		if (hub) return hub;
	}
	if (env.DB && creativeInHub(env)) {
		const hub = await hubCreativeAction(env.DB, action);
		if (hub) return hub;
		if (action.action === 'cantMakeIt')
			return cantMakeItSplit(env.DB, action, (a) => sendToSheet(env, a, fetcher));
	}
	return sendToSheet(env, action, fetcher);
}

async function sendToSheet(
	env: SheetEnv,
	action: Action,
	fetcher: typeof fetch
): Promise<ActionResult> {
	if (isFake(env)) {
		return { ok: false, reason: 'forbidden', message: 'No Sheet connected yet (fixture mode)' };
	}
	// The script is retired: nothing reaches its web app (scriptRetired).
	if (scriptRetired(env)) {
		return { ok: false, reason: 'forbidden', message: 'The Sheet script is retired' };
	}
	try {
		const body = await sign(env.SHEET_SECRET, JSON.stringify(action));
		const res = await fetcher(env.SHEET_URL!, {
			method: 'POST',
			redirect: 'follow',
			headers: { 'content-type': 'text/plain;charset=utf-8' },
			body: JSON.stringify(body)
		});
		if (!res.ok) return { ok: false, reason: 'unreachable', message: `HTTP ${res.status}` };
		const out = (await res.json()) as ActionResult;
		if (typeof out !== 'object' || out === null || typeof out.ok !== 'boolean') {
			return { ok: false, reason: 'unreachable', message: 'Unexpected reply from the Sheet' };
		}
		return out;
	} catch (e) {
		return { ok: false, reason: 'unreachable', message: (e as Error).message };
	}
}
