// The stored side of leader email holds (docs/REFERENCE.md "Leader email holds"), the only writer of
// `email_holds`. A hold is keyed like email_prefs (stopKey: the rota name, or the address for someone
// off the Roster). Someone off the Roster is added by address and keyed `guest:<sign-in id>` once they
// sign in, so a send for a guest checks both keys (`holdKeys`). Capability checks are the routes'
// job; rows are never deleted.
import { HOLD_ALL, isHoldKind, type HoldKind } from '#lib/email-holds.js';
import type { EmailSetting } from '#lib/email-settings.js';
import { audit } from './db.js';
/** Same as mail-optout's stopKey (kept here so the two modules do not import each other). */
const stopKey = (person: string) => person.trim().toLowerCase();

const isGuest = (key: string) => /^guest:./i.test(key);

/** The keys a send for this person is checked against: the key, plus a guest's sign-in address. */
export async function holdKeys(db: D1Database, person: string): Promise<string[]> {
	const key = stopKey(person);
	if (!isGuest(key)) return [key];
	const user = await db
		.prepare(`SELECT email FROM "user" WHERE lower(id) = ? LIMIT 1`)
		.bind(key.slice('guest:'.length))
		.first<{ email: string }>();
	const address = stopKey(user?.email ?? '');
	return address ? [key, address] : [key];
}

/** Whether a leader has held this kind (or everything) for any of the keys. Never throws. */
export async function isHeld(
	db: D1Database,
	keys: readonly string[],
	kind: EmailSetting
): Promise<boolean> {
	if (!keys.length) return false;
	try {
		const row = await db
			.prepare(
				`SELECT 1 FROM email_holds WHERE cleared_at IS NULL AND kind IN (?1, '${HOLD_ALL}')
				 AND person IN (${keys.map((_, i) => `?${i + 2}`).join(', ')}) LIMIT 1`
			)
			.bind(kind, ...keys.map(stopKey))
			.first();
		return !!row;
	} catch (e) {
		console.error('[mail] holds not read', (e as Error).name);
		// Unreadable reads as held: a leader asked for silence, so a fault must not break it.
		return true;
	}
}

/** Everyone held for this kind (or everything), for a send run's one read. Never throws. */
export async function heldFor(db: D1Database, kind: EmailSetting): Promise<Set<string>> {
	try {
		const r = await db
			.prepare(
				`SELECT person FROM email_holds WHERE cleared_at IS NULL AND kind IN (?, '${HOLD_ALL}')`
			)
			.bind(kind)
			.all<{ person: string }>();
		return new Set(r.results.map((x) => x.person));
	} catch (e) {
		console.error('[mail] holds not read', (e as Error).name);
		return new Set();
	}
}

/** Every live hold, by person key, for the leaders' screens. */
export async function allHolds(db: D1Database): Promise<Map<string, HoldKind[]>> {
	const r = await db
		.prepare(`SELECT person, kind FROM email_holds WHERE cleared_at IS NULL`)
		.all<{ person: string; kind: string }>();
	const out = new Map<string, HoldKind[]>();
	for (const row of r.results) {
		if (!isHoldKind(row.kind)) continue;
		out.set(row.person, [...(out.get(row.person) ?? []), row.kind]);
	}
	return out;
}

/** One person's live holds (their settings page). */
export async function holdsOf(db: D1Database, keys: readonly string[]): Promise<Set<HoldKind>> {
	if (!keys.length) return new Set();
	const r = await db
		.prepare(
			`SELECT kind FROM email_holds WHERE cleared_at IS NULL
			 AND person IN (${keys.map((_, i) => `?${i + 1}`).join(', ')})`
		)
		.bind(...keys.map(stopKey))
		.all<{ kind: string }>();
	return new Set(r.results.map((x) => x.kind).filter(isHoldKind));
}

/** Hold (on) or lift (off) one kind for one person. One write, audited. */
export async function setHold(
	db: D1Database,
	person: string,
	kind: HoldKind,
	on: boolean,
	by: string,
	now = new Date()
): Promise<void> {
	const key = stopKey(person);
	const at = now.toISOString();
	if (on) {
		await db
			.prepare(
				`INSERT INTO email_holds (person, kind, set_by, set_at, cleared_at) VALUES (?1, ?2, ?3, ?4, NULL)
				 ON CONFLICT (person, kind) DO UPDATE SET set_by = ?3, set_at = ?4, cleared_at = NULL
				 WHERE email_holds.cleared_at IS NOT NULL`
			)
			.bind(key, kind, by, at)
			.run();
	} else {
		await db
			.prepare(
				`UPDATE email_holds SET cleared_at = ? WHERE person = ? AND kind = ? AND cleared_at IS NULL`
			)
			.bind(at, key, kind)
			.run();
	}
	await audit(db, by, on ? 'email-hold' : 'email-hold-lifted', { kind });
}

/** The person key behind a screen row key (`rota:<name>` or `email:<address>`), or null. */
export function holdPersonOf(rowKey: string): string | null {
	const m = /^(rota|email):(.+)$/.exec(rowKey.trim());
	return m ? stopKey(m[2]) : null;
}

/** Every live hold, by screen row key, for rows built by access-screen or teams-screen. */
export function holdsByRow(
	rows: readonly { key: string }[],
	holds: Map<string, HoldKind[]>,
	refs?: Map<string, string>
): Record<string, HoldKind[]> {
	const out: Record<string, HoldKind[]> = {};
	for (const r of rows) {
		const person = holdPersonOf(refs?.get(r.key) ?? r.key);
		const h = person ? holds.get(person) : undefined;
		if (h?.length) out[r.key] = h;
	}
	return out;
}
