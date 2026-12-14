// Worship band members who are not On rota, for the events rota (docs/REFERENCE.md "Events rota"). They sign
// in with a worship team row or an old worship grant, so the hub keys them `guest:<sign-in id>`
// (personKey), never by a typed name. Only someone who has signed in at least once has an id, so
// only they can be put on an event. Others see them by first name only; an address never leaves
// this module, and a name that looks like an address is "Worship team". Never throws.
import type { Person } from '#lib/rota-types.js';
import { isGuestKey } from '#lib/worship-access.js';
import { isEligible } from './access.js';

export interface EventGuest {
	/** `guest:<sign-in id>`: the key stored on the place. */
	key: string;
	/** First name, or "Worship team" when nobody typed one. */
	name: string;
	/** Full name for leaders' pickers and lists, or "Worship team" (Nathan, 2026-12-14). */
	full?: string;
}

const norm = (s: string) => s.trim().toLowerCase();
export const GUEST_WORDS = 'Worship team';

/** "Sam" from "Sam Jones"; an address or a blank is never a name. */
/** The whole name as typed, or "Worship team" when there is none (never an address). */
export const guestFull = (name: string | null | undefined): string => {
	const n = (name ?? '').trim().replace(/\s+/g, ' ');
	return !n || n.includes('@') ? GUEST_WORDS : n;
};

export const guestFirst = (name: string | null | undefined): string => {
	const n = (name ?? '').trim();
	return !n || n.includes('@') ? GUEST_WORDS : (n.split(/\s+/)[0] ?? GUEST_WORDS);
};

/**
 * The worship team off the rota who have signed in: live worship rows in team_members (kind
 * email) and live `worship` / `worshipLead` email grants, joined to the sign-in table by
 * address. Anyone whose address belongs to an On rota Roster person is left out (they are keyed
 * by their rota name and are already in the team's list).
 */
export async function worshipGuests(
	db: D1Database,
	people: readonly Pick<Person, 'email' | 'status'>[]
): Promise<EventGuest[]> {
	const onRota = new Set(people.filter((p) => isEligible(p)).map((p) => norm(p.email)));
	const rows = await db
		.prepare(
			`SELECT u.id AS id, x.subject AS email, x.name AS name FROM (
			   SELECT subject, name FROM team_members
			     WHERE kind = 'email' AND team = 'worship' AND revoked_at IS NULL
			   UNION ALL
			   SELECT subject, name FROM role_grants
			     WHERE kind = 'email' AND role IN ('worship', 'worshipLead') AND revoked_at IS NULL
			 ) x JOIN "user" u ON lower(u.email) = x.subject`
		)
		.all<{ id: string; email: string; name: string | null }>()
		.then((r) => r.results)
		.catch(() => []);
	const byKey = new Map<string, EventGuest>();
	for (const r of rows) {
		if (onRota.has(norm(r.email))) continue;
		const key = `guest:${r.id}`;
		const had = byKey.get(key);
		const name = guestFirst(r.name);
		if (!had || had.name === GUEST_WORDS) byKey.set(key, { key, name, full: guestFull(r.name) });
	}
	return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * How a place's holder is shown to others: a guest by their first name from `guests` (or
 * "Worship team"), anyone else by `rota` (the caller's own short form of a Roster name).
 */
export function placeName(
	person: string,
	guests: readonly EventGuest[],
	rota: (name: string) => string
): string {
	if (!isGuestKey(person)) return rota(person);
	return guests.find((g) => g.key === person)?.name ?? GUEST_WORDS;
}
