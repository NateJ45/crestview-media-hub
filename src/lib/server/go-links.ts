// One-tap links for FUTURE emails (nobody is sent them yet): signed, expiring, single-purpose
// URLs, /go/<kind>/<token>, that work without signing in, for exactly one action. They never
// create a session. Needs the Worker secret LINK_SECRET; without it every /go route answers
// "This link is not switched on yet" and the builder returns no links.
//
// token = base64url(payload) + "." + base64url(signature)
//   payload   = JSON [1, kind, person, serviceRowId, expiryUnixSeconds]
//   signature = HMAC-SHA256(LINK_SECRET as UTF-8 bytes, "go1." + base64url(payload))
// The kind in the path must equal the kind in the payload (a confirm token cannot open /cant).
import type { Service } from '#lib/rota-types.js';
import { jobsOf } from '#lib/team.js';
import { addDays, todayIso } from './db.js';
import { publicOrigin, type OriginEnv } from './origin.js';

export const KINDS = ['confirm', 'cant', 'checklist', 'sunday'] as const;
export type GoKind = (typeof KINDS)[number];

export const isKind = (v: unknown): v is GoKind => (KINDS as readonly unknown[]).includes(v);

export interface GoEnv extends OriginEnv {
	LINK_SECRET?: string;
}

export interface GoPayload {
	kind: GoKind;
	person: string;
	/** The Schedule row id, "yyyy-MM-dd" or "yyyy-MM-dd#2". */
	service: string;
	/** Unix seconds. */
	exp: number;
}

const VERSION = 1;
const DOMAIN = 'go1.';
const MAX_TOKEN = 700;
/** A link is never good for longer than this, whatever the service date. */
export const MAX_LIFE_DAYS = 21;
const enc = new TextEncoder();
const dec = new TextDecoder();

// ---------- base64url ----------

export function toB64(bytes: Uint8Array): string {
	let s = '';
	for (const b of bytes) s += String.fromCharCode(b);
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64(text: string): Uint8Array<ArrayBuffer> | null {
	if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
	const std = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
	try {
		const bin = atob(std);
		const out = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
		return out;
	} catch {
		return null;
	}
}

export async function hmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
	return crypto.subtle.importKey(
		'raw',
		enc.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		[usage]
	);
}

// ---------- expiry ----------

/**
 * When a link for a service on `serviceDate` stops working: the end of the day AFTER the
 * service (midnight at the start of the second day, church time), but never more than 21
 * days after it was issued. Unix seconds.
 */
export function defaultExpiry(serviceDate: string, issuedMs: number): number {
	const target = addDays(serviceDate, 2);
	const [y, m, d] = target.split('-').map(Number);
	// Midnight in New York is 04:00 UTC in summer time and 05:00 UTC otherwise.
	let end = Date.UTC(y, m - 1, d, 4);
	if (todayIso(new Date(end)) !== target) end = Date.UTC(y, m - 1, d, 5);
	return Math.floor(Math.min(end, issuedMs + MAX_LIFE_DAYS * 86_400_000) / 1000);
}

// ---------- sign and verify ----------

export async function signToken(secret: string, p: GoPayload): Promise<string> {
	const body = toB64(enc.encode(JSON.stringify([VERSION, p.kind, p.person, p.service, p.exp])));
	const sig = await crypto.subtle.sign(
		'HMAC',
		await hmacKey(secret, 'sign'),
		enc.encode(DOMAIN + body)
	);
	return `${body}.${toB64(new Uint8Array(sig))}`;
}

export type TokenFailure = 'malformed' | 'bad_signature' | 'wrong_kind' | 'expired';
export type TokenResult = { ok: true; payload: GoPayload } | { ok: false; reason: TokenFailure };

/** Check a token for the route `kind`. The signature compare is constant-time (subtle.verify). */
export async function verifyToken(
	secret: string | undefined,
	kind: GoKind,
	token: string,
	now = Date.now()
): Promise<TokenResult> {
	if (!secret) return { ok: false, reason: 'bad_signature' };
	if (token.length > MAX_TOKEN) return { ok: false, reason: 'malformed' };
	const parts = token.split('.');
	if (parts.length !== 2) return { ok: false, reason: 'malformed' };
	const sig = fromB64(parts[1]);
	const raw = fromB64(parts[0]);
	if (!sig || !raw || sig.length !== 32) return { ok: false, reason: 'malformed' };
	const good = await crypto.subtle.verify(
		'HMAC',
		await hmacKey(secret, 'verify'),
		sig,
		enc.encode(DOMAIN + parts[0])
	);
	if (!good) return { ok: false, reason: 'bad_signature' };
	let v: unknown;
	try {
		v = JSON.parse(dec.decode(raw));
	} catch {
		return { ok: false, reason: 'malformed' };
	}
	if (
		!Array.isArray(v) ||
		v.length !== 5 ||
		v[0] !== VERSION ||
		!isKind(v[1]) ||
		typeof v[2] !== 'string' ||
		!v[2] ||
		typeof v[3] !== 'string' ||
		!/^\d{4}-\d{2}-\d{2}(#\d{1,2})?$/.test(v[3]) ||
		typeof v[4] !== 'number' ||
		!Number.isFinite(v[4])
	) {
		return { ok: false, reason: 'malformed' };
	}
	if (v[1] !== kind) return { ok: false, reason: 'wrong_kind' };
	if (v[4] * 1000 <= now) return { ok: false, reason: 'expired' };
	return { ok: true, payload: { kind: v[1], person: v[2], service: v[3], exp: v[4] } };
}

// ---------- building links ----------

/**
 * Absolute URLs for `kinds`, for one person and one row. Empty when LINK_SECRET or the
 * hub address is not set. `requestUrl` is the fallback address (as in publicOrigin).
 */
export async function linksFor(
	env: GoEnv,
	person: string,
	serviceId: string,
	kinds: readonly GoKind[],
	now = Date.now(),
	requestUrl?: URL | string
): Promise<Partial<Record<GoKind, string>>> {
	const origin = publicOrigin(env, requestUrl);
	if (!env.LINK_SECRET || !origin || !person || !/^\d{4}-\d{2}-\d{2}(#\d{1,2})?$/.test(serviceId)) {
		return {};
	}
	const exp = defaultExpiry(serviceId.slice(0, 10), now);
	const out: Partial<Record<GoKind, string>> = {};
	for (const kind of new Set(kinds)) {
		if (!isKind(kind)) continue;
		const token = await signToken(env.LINK_SECRET, { kind, person, service: serviceId, exp });
		out[kind] = `${origin}/go/${kind}/${token}`;
	}
	return out;
}

// ---------- what a link may still do ----------

export type RowCheck =
	{ ok: true; service: Service } | { ok: false; reason: 'missing' | 'past' | 'no-job' };

/**
 * `confirm`, `cant` and `checklist` work only while the person still holds a job on the
 * row and the row is not in the past. `sunday` only needs the row to exist.
 */
export function checkRow(
	kind: GoKind,
	service: Service | null,
	person: string,
	today: string
): RowCheck {
	if (!service) return { ok: false, reason: 'missing' };
	if (kind === 'sunday') return { ok: true, service };
	if (service.date < today) return { ok: false, reason: 'past' };
	if (!jobsOf(service, person).length) return { ok: false, reason: 'no-job' };
	return { ok: true, service };
}

/** Is this person on that row's team without a job (standby or learning)? */
export function onTeamWithoutJob(service: Service, person: string): boolean {
	return service.standby === person || service.learning === person;
}

// ---------- scanners and previewers ----------

const BOT_UA =
	/bot\b|crawl|spider|slurp|preview|scanner|safelinks|facebookexternalhit|whatsapp|slack|twitter|linkedin|telegram|discord|skype|googleimageproxy|yahoomailproxy|barracuda|proofpoint|mimecast|zscaler|symantec|trendmicro|forcepoint|fireeye|python-requests|python-urllib|\bcurl\/|\bwget\/|go-http-client|java\/|libwww|headlesschrome|phantomjs|node-fetch|axios/i;

export interface AutomaticVerdict {
	automatic: boolean;
	why: string | null;
}

/**
 * Email scanners and link previewers fetch links before a person does. A fetch that is not
 * clearly a person opening the page in a browser must not record anything: show the
 * "Yes, I'll be there" button instead. Automatic when the method is not GET, a prefetch or
 * preview header is present, `Sec-Fetch-Dest` is not "document" (every current browser sends it
 * on a link click; a scanner dressed as a browser often does not), or the user agent is empty or
 * on the scanner list.
 */
export function isAutomatic(method: string, headers: Pick<Headers, 'get'>): AutomaticVerdict {
	if (method.toUpperCase() !== 'GET') return { automatic: true, why: 'method' };
	const h = (n: string) => (headers.get(n) ?? '').toLowerCase();
	if (/prefetch|prerender/.test(h('purpose')) || /prefetch|prerender/.test(h('sec-purpose'))) {
		return { automatic: true, why: 'purpose' };
	}
	if (h('x-purpose') === 'preview' || h('x-moz') === 'prefetch') {
		return { automatic: true, why: 'preview' };
	}
	const dest = h('sec-fetch-dest');
	if (dest && dest !== 'document') return { automatic: true, why: 'fetch-dest' };
	const ua = headers.get('user-agent') ?? '';
	if (!ua.trim()) return { automatic: true, why: 'no-user-agent' };
	if (BOT_UA.test(ua)) return { automatic: true, why: 'user-agent' };
	if (!dest) return { automatic: true, why: 'fetch-dest' };
	return { automatic: false, why: null };
}

// ---------- the pages' shared answers ----------

/** The "not switched on" page for /go when LINK_SECRET is unset: plain, 404, never cached. */
export function notSwitchedOn(): Response {
	return new Response(
		'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="robots" content="noindex"><title>Not switched on yet · Crestview Media &amp; Worship</title><body style="font:18px/1.5 system-ui,sans-serif;max-width:30rem;margin:0 auto;padding:max(20vh,48px) 24px"><h1 style="font:600 26px/1.2 system-ui,sans-serif;margin:0 0 12px">This link is not switched on yet</h1><p style="margin:0 0 24px;opacity:.75">Sign in to the Media Team hub to see your Sundays.</p><a href="/sign-in?next=/my" style="display:inline-block;min-height:44px;line-height:44px;padding:0 24px;border-radius:999px;background:#0c2a66;color:#fff;font-weight:600;text-decoration:none">Team sign in</a></body></html>',
		{
			status: 404,
			headers: {
				'content-type': 'text/html; charset=utf-8',
				'cache-control': 'no-store',
				'referrer-policy': 'no-referrer',
				'x-robots-tag': 'noindex'
			}
		}
	);
}

/** Headers every /go response carries. */
export function goHeaders(h: Headers): void {
	h.set('cache-control', 'no-store');
	// same-origin, not no-referrer: no-referrer makes the browser send `Origin: null` on the page's
	// own form POST ("Change answer"), which SvelteKit refuses as cross-site. same-origin still
	// keeps the token out of any request to another site.
	h.set('referrer-policy', 'same-origin');
	h.set('x-robots-tag', 'noindex');
}
