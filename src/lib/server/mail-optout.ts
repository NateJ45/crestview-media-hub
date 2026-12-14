// "Stop these emails" and the email settings' store (docs/REFERENCE.md "Hub mail"). Every email a
// person may stop carries a signed link to /go/stop/<token> and a one-click List-Unsubscribe. The
// page asks first: a GET never writes (mail scanners open links). The one-click POST is a mail
// app's, so it arrives at the sidecar Worker and is passed to /api/unsubscribe as JSON.
//
// The token is signed with LINK_SECRET under its own domain (`stop1.`), holds the person key and
// the setting, and does not expire (an old email's link keeps working). Without LINK_SECRET there is
// no link at all. `email_prefs` is app-owned and rows are never deleted.
import {
	EMAIL_SETTINGS,
	isEmailSetting,
	type EmailChoice,
	type EmailSetting
} from '#lib/email-settings.js';
import { heldFor } from './email-holds.js';
import { fromB64, hmacKey, toB64 } from './go-links.js';

/** Tokens in emails sent before the settings existed named the email, not the setting. */
const OLD_KINDS: Record<string, EmailSetting> = {
	friday: 'sunday',
	'shoot-week': 'week',
	'creative-alerts': 'leaders'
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
	kind: EmailSetting
): Promise<string> {
	const body = toB64(enc.encode(JSON.stringify([VERSION, stopKey(person), kind])));
	return `${body}.${await sign(secret, body)}`;
}

/** The person and kind of a token, or null (no secret, bad shape, bad signature). Never writes. */
export async function verifyStopToken(
	secret: string | undefined,
	token: string
): Promise<{ person: string; kind: EmailSetting } | null> {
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
		if (typeof v[1] !== 'string' || !v[1] || v[1].length > 200) return null;
		const kind = OLD_KINDS[v[2] as string] ?? v[2];
		return isEmailSetting(kind) ? { person: v[1], kind } : null;
	} catch {
		return null;
	}
}

/** The page address for one person and kind, or undefined (no secret or no hub address). */
export async function stopLink(
	env: { LINK_SECRET?: string },
	origin: string,
	person: string,
	kind: EmailSetting
): Promise<string | undefined> {
	if (!env.LINK_SECRET || !origin.startsWith('https://') || !person.trim()) return undefined;
	return `${origin}/go/stop/${await signStopToken(env.LINK_SECRET, person, kind)}`;
}

/**
 * The mail app's one-click address for a stop page: the same token on the sidecar Worker, because
 * SvelteKit refuses a cross-site form POST with no Origin. Undefined without a wss REALTIME_URL.
 */
export function oneClickLink(
	env: { REALTIME_URL?: string },
	stopUrl: string | undefined
): string | undefined {
	const token = stopUrl?.split('/go/stop/')[1];
	const live = env.REALTIME_URL ?? '';
	if (!token || !live.startsWith('wss://')) return undefined;
	return `https://${new URL(live).host}/unsubscribe/${token}`;
}

/**
 * The people (keys) who turned this setting off, or whom a leader held it for (email-holds.ts).
 * Two reads for a send run. Never throws.
 */
export async function stoppedFor(db: D1Database, kind: EmailSetting): Promise<Set<string>> {
	const held = await heldFor(db, kind);
	try {
		const r = await db
			.prepare(`SELECT person FROM email_prefs WHERE kind = ? AND choice = 'off'`)
			.bind(kind)
			.all<{ person: string }>();
		return new Set([...r.results.map((x) => x.person), ...held]);
	} catch (e) {
		console.error('[mail] stopped list not read', (e as Error).name);
		// Unreadable reads as "stopped by nobody": the switch for the whole kind stays the brake.
		return held;
	}
}

/** One person's own choices, the default wherever they changed nothing. */
export async function choicesFor(
	db: D1Database,
	person: string
): Promise<Record<EmailSetting, EmailChoice>> {
	const r = await db
		.prepare(`SELECT kind, choice FROM email_prefs WHERE person = ?`)
		.bind(stopKey(person))
		.all<{ kind: string; choice: EmailChoice }>();
	const out = Object.fromEntries(
		Object.entries(EMAIL_SETTINGS).map(([k, v]) => [k, v.fallback])
	) as Record<EmailSetting, EmailChoice>;
	for (const row of r.results) if (isEmailSetting(row.kind)) out[row.kind] = row.choice;
	return out;
}

export async function isStopped(
	db: D1Database,
	person: string,
	kind: EmailSetting
): Promise<boolean> {
	return (await choicesFor(db, person))[kind] === 'off';
}

/** One of the setting's own choices. One write. */
export async function setChoice(
	db: D1Database,
	person: string,
	kind: EmailSetting,
	choice: EmailChoice,
	now = new Date()
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO email_prefs (person, kind, choice, updated_at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT (person, kind) DO UPDATE SET choice = ?3, updated_at = ?4`
		)
		.bind(stopKey(person), kind, choice, now.toISOString())
		.run();
}

/** Stop (true) or start again at the setting's default (false). One write. */
export async function setStopped(
	db: D1Database,
	person: string,
	kind: EmailSetting,
	stop: boolean,
	now = new Date()
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO email_prefs (person, kind, choice, updated_at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT (person, kind) DO UPDATE SET choice = ?3, updated_at = ?4`
		)
		.bind(stopKey(person), kind, stop ? 'off' : EMAIL_SETTINGS[kind].fallback, now.toISOString())
		.run();
}
