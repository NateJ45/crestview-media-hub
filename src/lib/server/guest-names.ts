// First names for people off the rota, who are keyed `guest:<sign-in id>` (personKey) wherever
// they hold something (a shoot spot, a shot tick). Others see them by first name only, like a
// Roster person; the key and the address never leave the server. A name that looks like an
// address, or no name, is "Team member". One query for all of them; never throws.
import type { Person } from '#lib/rota-types.js';
import { isGuestKey } from '#lib/worship-access.js';
import { isEligible, parseEmails } from './access.js';

export const GUEST_NAME_WORDS = 'Team member';

/** "Sam" from "Sam Jones"; an address or a blank is never a name. */
export const guestFirstName = (name: string | null | undefined): string => {
	const n = (name ?? '').trim();
	return !n || n.includes('@') ? GUEST_NAME_WORDS : (n.split(/\s+/)[0] ?? GUEST_NAME_WORDS);
};

/** The first name for each `guest:<id>` among `keys` (other keys are left out). */
export async function guestFirstNames(
	db: D1Database,
	keys: Iterable<string>
): Promise<Map<string, string>> {
	const ids = [...new Set([...keys].filter(isGuestKey).map((k) => k.slice('guest:'.length)))];
	const out = new Map<string, string>();
	if (!ids.length) return out;
	const rows = await db
		.prepare(`SELECT id, name FROM "user" WHERE id IN (${ids.map(() => '?').join(', ')})`)
		.bind(...ids)
		.all<{ id: string; name: string | null }>()
		.then((r) => r.results ?? [])
		.catch(() => []);
	for (const id of ids) out.set(`guest:${id}`, GUEST_NAME_WORDS);
	for (const r of rows) out.set(`guest:${r.id}`, guestFirstName(r.name));
	return out;
}

/** How a holder is shown to others: a guest by first name, a Roster name by its first word. */
export function holderFirst(person: string, names: ReadonlyMap<string, string>): string {
	if (isGuestKey(person)) return names.get(person) ?? GUEST_NAME_WORDS;
	return person.split(/\s+/)[0] || person;
}

/**
 * The Creative and Worship teams who are keyed `guest:<sign-in id>` and have signed in at least
 * once (only then is there an id), for a leader's "who has it" list. Roster people keyed by their
 * rota name, and admins, are left out. Never an address. Never throws.
 */
export async function teamGuests(
	db: D1Database,
	people: readonly Pick<Person, 'email' | 'status' | 'creativeRota' | 'bandRota'>[],
	adminEmails: string | undefined
): Promise<{ key: string; name: string }[]> {
	const byName = new Set(
		people
			.filter((p) => isEligible(p) || p.creativeRota || p.bandRota)
			.map((p) => p.email.trim().toLowerCase())
	);
	const admins = new Set(parseEmails(adminEmails));
	const rows = await db
		.prepare(
			`SELECT u.id AS id, x.subject AS email, x.name AS name FROM (
			   SELECT subject, name FROM team_members
			     WHERE kind = 'email' AND team IN ('creative', 'worship') AND revoked_at IS NULL
			   UNION ALL
			   SELECT subject, name FROM role_grants
			     WHERE kind = 'email' AND role IN ('creativeLead', 'worship', 'worshipLead')
			       AND revoked_at IS NULL
			 ) x JOIN "user" u ON lower(u.email) = x.subject`
		)
		.all<{ id: string; email: string; name: string | null }>()
		.then((r) => r.results ?? [])
		.catch(() => []);
	const out = new Map<string, string>();
	for (const r of rows) {
		const email = r.email.trim().toLowerCase();
		if (byName.has(email) || admins.has(email)) continue;
		const key = `guest:${r.id}`;
		const name = guestFirstName(r.name);
		if (!out.has(key) || out.get(key) === GUEST_NAME_WORDS) out.set(key, name);
	}
	return [...out].map(([key, name]) => ({ key, name }));
}
