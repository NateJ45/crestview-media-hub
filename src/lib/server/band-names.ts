// Names for the band rota (docs/REFERENCE.md "Worship band rota", "Band people off the Roster").
// A band member is a Roster rota name or `guest:<sign-in id>` (a worship person off the Roster, as
// the choir list and the events rota key them). A guest has no Roster row, so their name is the
// one on their sign-in; others see it as a first name (or first name and last initial for leaders'
// pickers). An address never leaves this module: a name that looks like one is "Worship team".
// This module touches no `band_*` table (band-rota.ts is the only one that does).
import { isGuestKey } from '#lib/worship-access.js';
import { GUEST_WORDS, guestFirst } from './event-guests.js';

/** Sign-in names for the guest keys given (key to the name on the account, '' when none). */
export async function guestNames(
	db: D1Database,
	people: Iterable<string>
): Promise<Map<string, string>> {
	const ids = new Map<string, string>();
	for (const p of people) {
		const t = p.trim();
		if (isGuestKey(t)) ids.set(t.slice('guest:'.length), t);
	}
	const out = new Map<string, string>();
	if (!ids.size) return out;
	const rows = await db
		.prepare(`SELECT id, name FROM "user" WHERE id IN (SELECT value FROM json_each(?))`)
		.bind(JSON.stringify([...ids.keys()]))
		.all<{ id: string; name: string | null }>()
		.then((r) => r.results ?? [])
		.catch(() => []);
	for (const r of rows) {
		const key = ids.get(r.id);
		if (key) out.set(key, (r.name ?? '').trim());
	}
	return out;
}

/** Does this sign-in id exist? A guest may join the band only if so. */
export async function guestExists(db: D1Database, key: string): Promise<boolean> {
	if (!isGuestKey(key)) return false;
	const r = await db
		.prepare(`SELECT 1 AS x FROM "user" WHERE id = ?`)
		.bind(key.trim().slice('guest:'.length))
		.first()
		.catch(() => null);
	return !!r;
}

const rosterFirst = (rota: string) => rota.trim().split(/\s+/)[0] ?? '';

/** First name: a Roster name's first word, or a guest's first name from `names` ("Worship team" if none). */
export const bandFirst = (names: ReadonlyMap<string, string>, person: string): string =>
	isGuestKey(person) ? guestFirst(names.get(person)) : rosterFirst(person);

/** First name and last initial ("Sam K."), for a leader's list. A guest with one name is just that name. */
export function bandShort(names: ReadonlyMap<string, string>, person: string): string {
	const full = isGuestKey(person) ? (names.get(person) ?? '').trim() : person.trim();
	if (!full || full.includes('@')) return isGuestKey(person) ? GUEST_WORDS : full;
	const parts = full.split(/\s+/);
	return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}
