// Linked children and guardians (docs/GUARDIANS-PLAN.md, docs/REFERENCE.md "Linked children").
// The ONLY module that touches `guardian_links` (a spec scans the source). App-owned: the rota
// sync never writes it, and nothing here goes to the Sheet (the route that OKs a link sends the
// Roster's Guardian column through setRosterField). Ended, never deleted. Audit rows carry ids
// only: never a name, an address or what a guardian typed.
import { deviceName } from '#lib/devices.js';
import { audit, personByEmail, personByRota } from './db.js';
import { turnedAdults } from './minors.js';
import { stampTable } from './timing.js';

/**
 * The table's name, for a copy that must be rebuilt when a link changes (`keptWhile`). Adding it
 * here, in the one module that writes it, means every write raises its counter.
 */
export const GUARDIAN_TABLE = stampTable('guardian_links');

export type LinkState = 'asked' | 'linked' | 'ended';

export interface GuardianLink {
	id: number;
	/** The child's Roster rota name; '' while the link is only an ask. */
	child: string;
	/** A guardian on the team (their rota name), or '' with `guardianEmail` set. */
	guardianRota: string;
	guardianEmail: string;
	state: LinkState;
	/** What the guardian typed for the child (leaders only, until the OK picks the Roster row). */
	askedName: string;
	jobs: string;
	askedAt: string;
	okAt: string | null;
}

interface LinkRow {
	id: number;
	child: string;
	guardian_rota: string;
	guardian_email: string;
	state: string;
	asked_name: string;
	jobs: string;
	asked_at: string;
	ok_at: string | null;
}

const toLink = (r: LinkRow): GuardianLink => ({
	id: r.id,
	child: r.child,
	guardianRota: r.guardian_rota,
	guardianEmail: r.guardian_email,
	state: r.state as LinkState,
	askedName: r.asked_name,
	jobs: r.jobs,
	askedAt: r.asked_at,
	okAt: r.ok_at
});

const COLS = `id, child, guardian_rota, guardian_email, state, asked_name, jobs, asked_at, ok_at`;

/** Who a guardian is when asking about their own links. A team guardian has a rota name. */
export interface GuardianRef {
	rota?: string | null;
	email?: string | null;
}

const MAX_OPEN_ASKS = 5;

/** A child's name as typed: letters, spaces and the usual marks, 2 to 60 characters. */
export function cleanChildName(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	const t = raw.replace(/\s+/g, ' ').trim();
	if (t.length < 2 || t.length > 60) return null;
	// No digits, no @ (a name field must never carry an address or a number).
	if (/[\d@<>]/.test(t) || /[\u0000-\u001f\u007f]/.test(t)) return null;
	return t;
}

const cleanJobs = (raw: unknown): string =>
	typeof raw === 'string'
		? raw
				.replace(/[\u0000-\u001f\u007f]/g, ' ')
				.trim()
				.slice(0, 120)
		: '';

export type AskOutcome = { ok: true; id: number } | { ok: false; message: string };

async function insertAsk(
	db: D1Database,
	guardian: { rota: string; email: string },
	name: string,
	jobs: string,
	by: string
): Promise<AskOutcome> {
	const open = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM guardian_links WHERE state = 'asked' AND guardian_rota = ? AND guardian_email = ?`
		)
		.bind(guardian.rota, guardian.email)
		.first<{ n: number }>();
	if ((open?.n ?? 0) >= MAX_OPEN_ASKS) {
		return { ok: false, message: 'Several asks are already waiting. A leader will answer them.' };
	}
	try {
		const r = await db
			.prepare(
				`INSERT INTO guardian_links (guardian_rota, guardian_email, state, asked_name, jobs, asked_by, asked_at)
				 VALUES (?, ?, 'asked', ?, ?, ?, ?)`
			)
			.bind(guardian.rota, guardian.email, name, jobs, by, new Date().toISOString())
			.run();
		const id = Number(r.meta.last_row_id);
		await audit(db, by, 'guardian:ask', { id });
		return { ok: true, id };
	} catch {
		// The open-ask index: the same guardian and name is already waiting.
		return { ok: false, message: 'That ask is already with the leaders.' };
	}
}

/** A team member taps "Add my child" on My details: stores an ask and nothing else. */
export function askForChild(
	db: D1Database,
	guardianRota: string,
	input: { first: unknown; last: unknown; jobs?: unknown }
): Promise<AskOutcome> {
	const first = cleanChildName(input.first);
	const last = cleanChildName(input.last);
	if (!first || !last) {
		return Promise.resolve({ ok: false, message: "Add your child's first and last name." });
	}
	return insertAsk(
		db,
		{ rota: guardianRota, email: '' },
		`${first} ${last}`,
		cleanJobs(input.jobs),
		guardianRota
	);
}

/**
 * The public sign-up form, ticked "This is for my child": the guardian's email (a phone number
 * cannot sign in, so no ask is made for one) and the child's first name. Leaders OK it from Needs you.
 */
export function askFromEnquiry(
	db: D1Database,
	email: string,
	childFirst: unknown,
	jobs?: unknown
): Promise<AskOutcome> {
	const first = cleanChildName(childFirst);
	const clean = email.trim().toLowerCase();
	if (!first || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
		return Promise.resolve({ ok: false, message: 'No ask made.' });
	}
	return insertAsk(db, { rota: '', email: clean }, first, cleanJobs(jobs), 'sign-up form');
}

export async function getLink(db: D1Database, id: number): Promise<GuardianLink | null> {
	const r = await db
		.prepare(`SELECT ${COLS} FROM guardian_links WHERE id = ?`)
		.bind(id)
		.first<LinkRow>();
	return r ? toLink(r) : null;
}

/** Asks waiting for a leader, oldest first (`guardians.manage`). */
export async function listAsks(db: D1Database): Promise<GuardianLink[]> {
	const { results } = await db
		.prepare(`SELECT ${COLS} FROM guardian_links WHERE state = 'asked' ORDER BY asked_at, id`)
		.all<LinkRow>();
	return results.map(toLink);
}

/**
 * The Needs you rows (`guardians.manage`): one per ask, and one per live link whose child has
 * turned 18 (`adult`, until a leader keeps or ends it). Never throws.
 */
export async function childAsksForQueue(
	db: D1Database,
	now = new Date()
): Promise<{ id: number; name: string; at: string; adult?: boolean }[]> {
	try {
		const asks = (await listAsks(db)).map((a) => ({ id: a.id, name: a.askedName, at: a.askedAt }));
		const adults = (await listAdultLinks(db, now)).map((l) => ({
			id: l.id,
			name: l.child,
			at: l.okAt ?? l.askedAt,
			adult: true
		}));
		return [...asks, ...adults];
	} catch {
		return [];
	}
}

/**
 * Live links whose child has turned 18 (from the under-18 data) and that a leader has not yet
 * kept (`guardians.manage`). The hub never ends one by itself: a leader asks whether the young
 * adult now has their own email, then keeps or ends the link.
 */
export async function listAdultLinks(db: D1Database, now = new Date()): Promise<GuardianLink[]> {
	const adults = await turnedAdults(db, now);
	if (!adults.size) return [];
	const { results } = await db
		.prepare(
			`SELECT ${COLS} FROM guardian_links WHERE state = 'linked' AND kept_at IS NULL ORDER BY child, id`
		)
		.all<LinkRow>();
	return results.map(toLink).filter((l) => adults.has(l.child));
}

/** "Keep the link": quiets the row, changes nothing else. One guarded UPDATE, ids-only audit. */
export async function keepLink(db: D1Database, id: number, by: string): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE guardian_links SET kept_by = ?, kept_at = ? WHERE id = ? AND state = 'linked' AND kept_at IS NULL`
		)
		.bind(by, new Date().toISOString(), id)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, 'guardian:keep', { id });
	return true;
}

/** Every live link, for the leaders' list (`guardians.manage`). */
export async function listLinked(db: D1Database): Promise<GuardianLink[]> {
	const { results } = await db
		.prepare(`SELECT ${COLS} FROM guardian_links WHERE state = 'linked' ORDER BY child, id`)
		.all<LinkRow>();
	return results.map(toLink);
}

/** Live links of one child (a leader's view of who signs in for them). */
export async function linksOfChild(db: D1Database, child: string): Promise<GuardianLink[]> {
	const { results } = await db
		.prepare(
			`SELECT ${COLS} FROM guardian_links WHERE state = 'linked' AND lower(child) = lower(?) ORDER BY id`
		)
		.bind(child.trim())
		.all<LinkRow>();
	return results.map(toLink);
}

/** Rota names of everyone who has a live guardian link (the chat gates count them as under 18). */
export async function linkedChildNames(db: D1Database): Promise<string[]> {
	const { results } = await db
		.prepare(`SELECT DISTINCT child FROM guardian_links WHERE state = 'linked' AND child != ''`)
		.all<{ child: string }>();
	return results.map((r) => r.child);
}

/** True when this child has at least one live link (a leader's "Signs in through a guardian"). */
export async function hasLiveGuardian(db: D1Database, child: string): Promise<boolean> {
	return (await linksOfChild(db, child)).length > 0;
}

/** A guardian's own live links (the child's rota names, with the link id to end one). */
export async function linksOfGuardian(db: D1Database, who: GuardianRef): Promise<GuardianLink[]> {
	const rota = (who.rota ?? '').trim();
	const email = (who.email ?? '').trim().toLowerCase();
	if (!rota && !email) return [];
	const { results } = await db
		.prepare(
			`SELECT ${COLS} FROM guardian_links
			 WHERE state = 'linked'
			   AND ((? != '' AND lower(guardian_rota) = lower(?)) OR (? != '' AND guardian_email = ?))
			 ORDER BY child, id`
		)
		.bind(rota, rota, email, email)
		.all<LinkRow>();
	return results.map(toLink);
}

/** The Roster names of the children a guardian may look at: live links only. */
export async function childrenOf(db: D1Database, who: GuardianRef): Promise<string[]> {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const l of await linksOfGuardian(db, who)) {
		const k = l.child.toLowerCase();
		if (l.child && !seen.has(k)) {
			seen.add(k);
			out.push(l.child);
		}
	}
	return out;
}

/** Asks this guardian made that no leader has answered yet (the card on My details). */
export async function openAsksOf(db: D1Database, who: GuardianRef): Promise<GuardianLink[]> {
	const rota = (who.rota ?? '').trim();
	const email = (who.email ?? '').trim().toLowerCase();
	if (!rota && !email) return [];
	const { results } = await db
		.prepare(
			`SELECT ${COLS} FROM guardian_links
			 WHERE state = 'asked'
			   AND ((? != '' AND lower(guardian_rota) = lower(?)) OR (? != '' AND guardian_email = ?))
			 ORDER BY asked_at, id`
		)
		.bind(rota, rota, email, email)
		.all<LinkRow>();
	return results.map(toLink);
}

export type LinkOutcome = { ok: true; link: GuardianLink } | { ok: false; message: string };

/**
 * A leader's OK: the ask becomes a live link to the Roster row they picked. One guarded UPDATE that
 * names the state it leaves (a second tap, or a second leader, changes nothing). One live link per
 * child and guardian pair (the unique index). The caller sends the Roster's Guardian column.
 */
export async function confirmLink(
	db: D1Database,
	id: number,
	child: string,
	by: string
): Promise<LinkOutcome> {
	const name = child.trim();
	if (!name) return { ok: false, message: "Pick the child's row on the Roster first." };
	try {
		const r = await db
			.prepare(
				`UPDATE guardian_links SET state = 'linked', child = ?, ok_by = ?, ok_at = ?
				 WHERE id = ? AND state = 'asked'`
			)
			.bind(name, by, new Date().toISOString(), id)
			.run();
		if (!r.meta.changes) return { ok: false, message: 'That ask was already answered.' };
	} catch {
		return { ok: false, message: 'That guardian is already linked to that child.' };
	}
	await audit(db, by, 'guardian:ok', { id });
	const link = await getLink(db, id);
	return link ? { ok: true, link } : { ok: false, message: 'That ask is gone.' };
}

/** A leader says no to an ask: it is ended (kept for the record), nobody is told. */
export async function declineAsk(db: D1Database, id: number, by: string): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE guardian_links SET state = 'ended', ended_by = ?, ended_at = ? WHERE id = ? AND state = 'asked'`
		)
		.bind(by, new Date().toISOString(), id)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, 'guardian:decline', { id });
	return true;
}

/** Ends a live link (a leader on the child's page, or the guardian from My details). */
export async function endLink(
	db: D1Database,
	id: number,
	by: string,
	/** Set for a guardian ending their own: the link must be theirs. */
	owner?: GuardianRef
): Promise<{ ok: true; link: GuardianLink } | { ok: false }> {
	const link = await getLink(db, id);
	if (!link || link.state !== 'linked') return { ok: false };
	if (owner) {
		const mine =
			(!!owner.rota && link.guardianRota.toLowerCase() === owner.rota.trim().toLowerCase()) ||
			(!!owner.email &&
				!!link.guardianEmail &&
				link.guardianEmail === owner.email.trim().toLowerCase());
		if (!mine) return { ok: false };
	}
	const r = await db
		.prepare(
			`UPDATE guardian_links SET state = 'ended', ended_by = ?, ended_at = ? WHERE id = ? AND state = 'linked'`
		)
		.bind(by, new Date().toISOString(), id)
		.run();
	if (!r.meta.changes) return { ok: false };
	await audit(db, by, 'guardian:end', { id });
	return { ok: true, link };
}

/** The value the Roster's Guardian column holds for a link: the rota name, else the address. */
export const rosterValueOf = (l: Pick<GuardianLink, 'guardianRota' | 'guardianEmail'>): string =>
	l.guardianRota || l.guardianEmail;

// ---------- the session's "looking at" choice ----------

/** The child a session is looking at (a rota name), or null. Read straight from the row: the
 *  session cookie cache would hold a stale value for a minute. */
export async function actingFor(db: D1Database, sessionId: string): Promise<string | null> {
	const r = await db
		.prepare(`SELECT acting_for FROM "session" WHERE id = ?`)
		.bind(sessionId)
		.first<{ acting_for: string | null }>();
	return r?.acting_for ? r.acting_for : null;
}

/**
 * Switch (or clear, with null) the session's child. Only for a name in the guardian's own live
 * children: anything else is refused and nothing is written.
 */
export async function setActing(
	db: D1Database,
	sessionId: string,
	who: GuardianRef,
	child: string | null
): Promise<boolean> {
	let value: string | null = null;
	if (child !== null && child !== '') {
		const mine = (await childrenOf(db, who)).find(
			(c) => c.toLowerCase() === child.trim().toLowerCase()
		);
		if (!mine) return false;
		value = mine;
	}
	await db.prepare(`UPDATE "session" SET acting_for = ? WHERE id = ?`).bind(value, sessionId).run();
	return true;
}

/**
 * The POST behind the switcher: the session's own address finds the guardian (a team guardian by
 * their Roster row, anyone by address), and only one of their live children may be chosen.
 * '' goes back to their own hub. False = refused, nothing written.
 */
export async function switchActing(
	db: D1Database,
	sessionId: string,
	email: string,
	child: string
): Promise<boolean> {
	const person = await personByEmail(db, email);
	return setActing(db, sessionId, { rota: person?.rota ?? '', email }, child);
}

// ---------- a linked child signs in through their guardian's inbox ----------
// docs/REFERENCE.md "Signing in through a guardian". The child gets their OWN Better Auth identity,
// one per link, at a synthetic address that can never be delivered (`.invalid` is reserved by
// RFC 2606): `child-<link id>@child.invalid`. The sign-in email is sent to the guardian's real
// address instead (auth.ts), so the address below is never shown, mailed or logged.

export const CHILD_DOMAIN = 'child.invalid';

/** The synthetic sign-in address of one link. */
export const childAddress = (linkId: number): string => `child-${linkId}@${CHILD_DOMAIN}`;

/** True for any address on the reserved child domain (the plain sign-in form never accepts one). */
export const isChildAddress = (email: string | null | undefined): boolean =>
	(email ?? '').trim().toLowerCase().endsWith(`@${CHILD_DOMAIN}`);

/** The link id inside a synthetic address, or null (a decoy or any other address). */
export function childLinkId(email: string | null | undefined): number | null {
	const m = /^child-(\d{1,9})@child\.invalid$/.exec((email ?? '').trim().toLowerCase());
	return m ? Number(m[1]) : null;
}

/** A first name typed on the sign-in page: letters, spaces and ' - . only, 1 to 30 characters. */
export function cleanChildFirst(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	const v = raw.trim().replace(/\s+/g, ' ');
	return v.length >= 1 && v.length <= 30 && /^[\p{L}][\p{L}'\-. ]*$/u.test(v) ? v : null;
}

/** The decoy a no-match answer uses: the same kind of address, matching no link, so the code screen
 *  and the pending cookie look exactly like a real one. */
export async function decoyChildAddress(seed: string): Promise<string> {
	const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`decoy:${seed}`));
	const hex = [...new Uint8Array(bytes).slice(0, 8)]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
	return `none-${hex}@${CHILD_DOMAIN}`;
}

const firstWord = (s: string) => s.trim().split(/\s+/)[0]?.toLowerCase() ?? '';

/**
 * The live link a guardian's address and a child's typed first name point at, or null. The
 * address is a guardian-only email on a link, or a team guardian's Roster email. The name matches
 * the child's rota name whole, or the first word of their rota name or full name (any case). If
 * the name fits two of that guardian's children and none exactly, nothing matches: never a guess.
 */
export async function findChildLink(
	db: D1Database,
	guardianEmail: string,
	typedName: string
): Promise<GuardianLink | null> {
	const email = guardianEmail.trim().toLowerCase();
	const name = typedName.trim().toLowerCase().replace(/\s+/g, ' ');
	if (!email || !name || isChildAddress(email)) return null;
	const person = await personByEmail(db, email);
	const links = (await linksOfGuardian(db, { rota: person?.rota, email })).filter((l) => l.child);
	const exact: GuardianLink[] = [];
	const byFirst: GuardianLink[] = [];
	for (const l of links) {
		const kid = await personByRota(db, l.child);
		if (!kid) continue; // off the Roster: nothing to sign in
		if (kid.rota.trim().toLowerCase() === name) exact.push(l);
		else if (firstWord(kid.rota) === name || firstWord(kid.full) === name) byFirst.push(l);
	}
	if (exact.length === 1) return exact[0];
	if (exact.length === 0 && byFirst.length === 1) return byFirst[0];
	return null;
}

/** Where a link's sign-in email really goes: the guardian's address, or their Roster email. */
export async function guardianAddress(db: D1Database, link: GuardianLink): Promise<string | null> {
	if (link.guardianEmail) return link.guardianEmail;
	if (!link.guardianRota) return null;
	const g = await personByRota(db, link.guardianRota);
	return g?.email.trim().toLowerCase() || null;
}

/** The first name the sign-in email says ("Sam is signing in"): letters, spaces and '-. only. */
export function childFirstName(rota: string): string {
	const w = rota.trim().split(/\s+/)[0] ?? '';
	return w.replace(/[^\p{L}'\-. ]/gu, '').slice(0, 30);
}

// ---------- a child's own devices ----------

export interface ChildDevice {
	id: string;
	name: string;
	since: string;
	lastSeen: string;
	shared: boolean;
}

const isoOf = (v: unknown): string => {
	const d = new Date(typeof v === 'number' || /^\d+$/.test(String(v)) ? Number(v) : String(v));
	return Number.isNaN(d.getTime()) ? '' : d.toISOString();
};

/** Every synthetic address this child has ever had (live or ended links: a session made through an
 *  ended link is still theirs to sign out). */
async function childAddresses(db: D1Database, child: string): Promise<string[]> {
	const { results } = await db
		.prepare(`SELECT id FROM guardian_links WHERE lower(child) = lower(?) AND child != ''`)
		.bind(child.trim())
		.all<{ id: number }>();
	return results.map((r) => childAddress(r.id));
}

const marks = (n: number) => Array.from({ length: n }, () => '?').join(',');

/** The child's own signed-in sessions: a rough device name, when, and the shared flag. No token,
 *  no network address. Guardians looking at the child's hub use no session of the child's. */
export async function childDevices(
	db: D1Database,
	child: string,
	now = new Date()
): Promise<ChildDevice[]> {
	const addrs = await childAddresses(db, child);
	if (!addrs.length) return [];
	const { results } = await db
		.prepare(
			`SELECT s.id, s.userAgent, s.createdAt, s.updatedAt, s.expiresAt, s.shared
			 FROM "session" s JOIN "user" u ON u.id = s.userId
			 WHERE lower(u.email) IN (${marks(addrs.length)})`
		)
		.bind(...addrs)
		.all<{
			id: string;
			userAgent: string | null;
			createdAt: unknown;
			updatedAt: unknown;
			expiresAt: unknown;
			shared: unknown;
		}>();
	return results
		.filter((r) => {
			const end = isoOf(r.expiresAt);
			return !end || end > now.toISOString();
		})
		.map((r) => ({
			id: r.id,
			name: deviceName(r.userAgent),
			since: isoOf(r.createdAt),
			lastSeen: isoOf(r.updatedAt) || isoOf(r.createdAt),
			shared: !!r.shared
		}))
		.sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
}

/**
 * "Sign out everywhere" for one child: deletes that child's own sessions and nobody else's (the
 * guardian's session is a different user). The caller has already checked the capability or the
 * live link. Audit is ids and a count only. A device already open keeps its cookie cache for up to
 * a minute (SESSION_CACHE_SECONDS), then the next request finds no session.
 */
export async function signOutChildEverywhere(
	db: D1Database,
	link: Pick<GuardianLink, 'id' | 'child'>,
	by: string
): Promise<number> {
	const addrs = await childAddresses(db, link.child);
	if (!addrs.length) return 0;
	const r = await db
		.prepare(
			`DELETE FROM "session" WHERE userId IN
			 (SELECT id FROM "user" WHERE lower(email) IN (${marks(addrs.length)}))`
		)
		.bind(...addrs)
		.run();
	const n = r.meta.changes ?? 0;
	await audit(db, by, 'guardian:signout', { id: link.id, n });
	return n;
}

/** The one live link of a child a guardian may manage (their own), by link id. */
export async function liveLinkOf(db: D1Database, id: number): Promise<GuardianLink | null> {
	const l = await getLink(db, id);
	return l && l.state === 'linked' && l.child ? l : null;
}
