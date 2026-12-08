// "Stop these emails" (docs/REFERENCE.md "Hub mail", 2026-12-08). The emails a person may stop
// (the Friday reminder, the Creative shoot-week email, the Creative leader alerts) carry a signed
// link to /go/stop/<token> and the same address as List-Unsubscribe. The page asks first: a GET
// never writes (mail scanners open links), only the page's own POST stops or starts the kind.
//
// The token is signed with LINK_SECRET under its own domain (`stop1.`), holds the person key and
// the kind, and does not expire (an old email's link keeps working). Without LINK_SECRET there is
// no link at all. `mail_optouts` is app-owned, never deleted: starting again sets `undone_at`.
import { fromB64, hmacKey, toB64 } from './go-links.js';

export const STOP_KINDS = ['friday', 'shoot-week', 'creative-alerts'] as const;
export type StopKind = (typeof STOP_KINDS)[number];
export const isStopKind = (v: unknown): v is StopKind =>
	(STOP_KINDS as readonly unknown[]).includes(v);

/** What each kind is called on the page and in the email foot. */
export const STOP_WORDS: Record<StopKind, string> = {
	friday: 'the Friday reminder',
	'shoot-week': 'the weekly shoot email',
	'creative-alerts': 'Creative leader alerts'
};

const DOMAIN = 'stop1.';
const VERSION = 1;
const MAX_TOKEN = 600;
const enc = new TextEncoder();
const dec = new TextDecoder();

/** The person key a row and a token use: the rota name or the address, trimmed, lower case. */
export const stopKey = (person: string) => person.trim().toLowerCase();

async function sign(secret: string, body: string): Promise<string> {
	const sig = await crypto.subtle.sign(
		'HMAC',
		await hmacKey(secret, 'sign'),
		enc.encode(DOMAIN + body)
	);
	return toB64(new Uint8Array(sig));
}

export async function signStopToken(
	secret: string,
	person: string,
	kind: StopKind
): Promise<string> {
	const body = toB64(enc.encode(JSON.stringify([VERSION, stopKey(person), kind])));
	return `${body}.${await sign(secret, body)}`;
}

/** The person and kind of a token, or null (no secret, bad shape, bad signature). Never writes. */
export async function verifyStopToken(
	secret: string | undefined,
	token: string
): Promise<{ person: string; kind: StopKind } | null> {
	if (!secret || token.length > MAX_TOKEN) return null;
	const parts = token.split('.');
	if (parts.length !== 2) return null;
	const raw = fromB64(parts[0]);
	const sig = fromB64(parts[1]);
	if (!raw || !sig || sig.length !== 32) return null;
	const good = await crypto.subtle.verify(
		'HMAC',
		await hmacKey(secret, 'verify'),
		sig,
		enc.encode(DOMAIN + parts[0])
	);
	if (!good) return null;
	try {
		const v = JSON.parse(dec.decode(raw));
		if (!Array.isArray(v) || v.length !== 3 || v[0] !== VERSION) return null;
		if (typeof v[1] !== 'string' || !v[1] || v[1].length > 200 || !isStopKind(v[2])) return null;
		return { person: v[1], kind: v[2] };
	} catch {
		return null;
	}
}

/** The page address for one person and kind, or undefined (no secret or no hub address). */
export async function stopLink(
	env: { LINK_SECRET?: string },
	origin: string,
	person: string,
	kind: StopKind
): Promise<string | undefined> {
	if (!env.LINK_SECRET || !origin.startsWith('https://') || !person.trim()) return undefined;
	return `${origin}/go/stop/${await signStopToken(env.LINK_SECRET, person, kind)}`;
}

/** The people (keys) who stopped this kind. One read for a whole send run. Never throws. */
export async function stoppedFor(db: D1Database, kind: StopKind): Promise<Set<string>> {
	try {
		const r = await db
			.prepare(`SELECT person FROM mail_optouts WHERE kind = ? AND undone_at IS NULL`)
			.bind(kind)
			.all<{ person: string }>();
		return new Set(r.results.map((x) => x.person));
	} catch (e) {
		console.error('[mail] stopped list not read', (e as Error).name);
		// Unreadable reads as "stopped by nobody": the switch for the whole kind stays the brake.
		return new Set();
	}
}

export async function isStopped(db: D1Database, person: string, kind: StopKind): Promise<boolean> {
	const row = await db
		.prepare(`SELECT 1 AS x FROM mail_optouts WHERE person = ? AND kind = ? AND undone_at IS NULL`)
		.bind(stopKey(person), kind)
		.first();
	return !!row;
}

/** Stop (true) or start again (false). One write; the row is kept either way. */
export async function setStopped(
	db: D1Database,
	person: string,
	kind: StopKind,
	stop: boolean,
	now = new Date()
): Promise<void> {
	const at = now.toISOString();
	if (stop)
		await db
			.prepare(
				`INSERT INTO mail_optouts (person, kind, at, undone_at) VALUES (?1, ?2, ?3, NULL)
				 ON CONFLICT (person, kind) DO UPDATE SET at = ?3, undone_at = NULL`
			)
			.bind(stopKey(person), kind, at)
			.run();
	else
		await db
			.prepare(
				`UPDATE mail_optouts SET undone_at = ? WHERE person = ? AND kind = ? AND undone_at IS NULL`
			)
			.bind(at, stopKey(person), kind)
			.run();
}
