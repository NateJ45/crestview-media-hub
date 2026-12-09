// Delivery tracking (docs/REFERENCE.md "Hub mail", "Delivery tracking"). The mail service posts
// `email.bounced` and `email.complained` events to /api/mail-events, Svix-signed (the same
// verifier as the worship inbound, `verifySvix`). Nothing is written before the signature checks
// out. Each event is matched to a person by address (their own, else a child's guardian address)
// and kept as ONE row in `mail_problems`: kind, first seen, last seen, cleared. Never the address,
// subject or content, and never in an audit row or log. A spam complaint stops their non-essential
// email until a leader marks it fixed (`sendToMember`); sign-in codes never go through that gate.
// Unset `MAIL_EVENTS_SECRET` = the route is a 404 (the mail service gives each webhook
// endpoint its own signing secret, so this is not `RESEND_INBOUND_SECRET`: see docs/SWITCH.md).
import type { Person } from '#lib/rota-types.js';
import { listPeople } from './db.js';
import { stopKey } from './mail-optout.js';
import { bodyText } from './read-capped.js';
import { verifySvix } from './worship-inbound.js';

export interface MailEventsEnv {
	DB: D1Database;
	MAIL_EVENTS_SECRET?: string;
}

export type ProblemKind = 'bounced' | 'complained';
export interface Problem {
	person: string;
	kind: ProblemKind;
	firstSeen: string;
	lastSeen: string;
}

const EVENT_BYTES = 64_000;
const bare = (v: unknown) =>
	String(v ?? '')
		.trim()
		.toLowerCase();

/** The person an address belongs to: their own email, else a child whose guardian it is. */
export function personForAddress(people: readonly Person[], address: string): string | null {
	const a = bare(address).replace(/^.*<([^<>]+)>\s*$/, '$1');
	if (!a.includes('@')) return null;
	const own = people.find((p) => bare(p.email) === a);
	if (own) return own.rota;
	const child = people.find((p) => bare(p.guardian) === a);
	return child ? child.rota : null;
}

/** Record one problem. A complaint is never softened by a later bounce; a cleared row restarts. */
export async function recordProblem(
	db: D1Database,
	person: string,
	kind: ProblemKind,
	now: Date
): Promise<void> {
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO mail_problems (person, kind, first_seen, last_seen, cleared_at)
			 VALUES (?1, ?2, ?3, ?3, NULL)
			 ON CONFLICT (person) DO UPDATE SET
			   kind = CASE WHEN mail_problems.cleared_at IS NULL AND mail_problems.kind = 'complained'
			               THEN 'complained' ELSE excluded.kind END,
			   first_seen = CASE WHEN mail_problems.cleared_at IS NULL THEN mail_problems.first_seen ELSE ?3 END,
			   last_seen = ?3,
			   cleared_at = NULL`
		)
		.bind(stopKey(person), kind, at)
		.run();
}

/** A leader's "Fixed", or a new address on the Roster. Returns whether a live row was cleared. */
export async function clearProblem(db: D1Database, person: string, now = new Date()) {
	const r = await db
		.prepare(`UPDATE mail_problems SET cleared_at = ? WHERE person = ? AND cleared_at IS NULL`)
		.bind(now.toISOString(), stopKey(person))
		.run();
	return !!r.meta.changes;
}

/** Live problems, newest first. Never throws. */
export async function liveProblems(db: D1Database): Promise<Problem[]> {
	try {
		const { results } = await db
			.prepare(
				`SELECT person, kind, first_seen, last_seen FROM mail_problems
				 WHERE cleared_at IS NULL ORDER BY last_seen DESC`
			)
			.all<{ person: string; kind: ProblemKind; first_seen: string; last_seen: string }>();
		return results.map((r) => ({
			person: r.person,
			kind: r.kind,
			firstSeen: r.first_seen,
			lastSeen: r.last_seen
		}));
	} catch {
		return [];
	}
}

/** Has this person a live spam complaint? The sender stops non-essential email while so. */
export async function hasComplaint(db: D1Database, person: string): Promise<boolean> {
	const row = await db
		.prepare(
			`SELECT 1 AS x FROM mail_problems WHERE person = ? AND kind = 'complained' AND cleared_at IS NULL`
		)
		.bind(stopKey(person))
		.first();
	return !!row;
}

/** The queue's input: first names of the people whose address is not reaching them. */
export async function problemsForQueue(
	db: D1Database
): Promise<{ person: string; first: string; kind: ProblemKind }[]> {
	const rows = await liveProblems(db);
	return rows.map((r) => ({ person: r.person, first: r.person.split(' ')[0], kind: r.kind }));
}

export async function handleMailEvents(
	env: MailEventsEnv,
	request: Request,
	now = Date.now()
): Promise<Response> {
	const reply = (body: unknown, status = 200) =>
		new Response(JSON.stringify(body), {
			status,
			headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
		});
	if (!env.MAIL_EVENTS_SECRET) return reply({ ok: false, reason: 'off' }, 404);
	const text = await bodyText(request, EVENT_BYTES);
	if (text === null) return reply({ ok: false, reason: 'too_large' }, 413);
	if (!(await verifySvix(env.MAIL_EVENTS_SECRET, request.headers, text, now)))
		return reply({ ok: false, reason: 'bad_signature' }, 401);
	let event: { type?: unknown; data?: Record<string, unknown> };
	try {
		event = JSON.parse(text);
	} catch {
		return reply({ ok: false, reason: 'malformed' }, 400);
	}
	const type = String(event.type ?? '');
	if (type !== 'email.bounced' && type !== 'email.complained')
		return reply({ ok: true, ignored: true });
	const data = event.data ?? {};
	if (type === 'email.bounced') {
		// Only a permanent bounce means the address is wrong; a full mailbox passes by itself.
		const bounce = (data.bounce ?? {}) as { type?: unknown };
		if (String(bounce.type ?? '').toLowerCase() !== 'permanent')
			return reply({ ok: true, ignored: true });
	}
	const to = Array.isArray(data.to) ? data.to : [];
	const kind: ProblemKind = type === 'email.bounced' ? 'bounced' : 'complained';
	try {
		const people = await listPeople(env.DB);
		let matched = 0;
		for (const a of to) {
			const person = personForAddress(people, String(a));
			if (!person) continue;
			await recordProblem(env.DB, person, kind, new Date(now));
			matched++;
		}
		return reply({ ok: true, matched });
	} catch {
		return reply({ ok: false, reason: 'error' }, 500);
	}
}
