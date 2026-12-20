// Who a leader may put on a shoot (docs/REFERENCE.md "Shoot board"): the Creative rota, anyone
// stored on the Creative team, and the Creative team off the Roster once they have signed in. Each
// comes with the key their spot is held under, the same one `personKey` gives them when they sign
// in, so the checklist, the reminders and the email all find them. One query a table, never one a
// person. Never an address.
import type { Person } from '#lib/rota-types.js';
import { isEligible, parseEmails } from './access.js';
import { listLeaders } from './av-access.js';
import { guestFirstName } from './guest-names.js';

export interface ShootPerson {
	/** A Roster name, or `guest:<sign-in id>`. */
	key: string;
	name: string;
}

const low = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

export async function shootPeople(
	db: D1Database,
	people: readonly Person[],
	adminEmails: string | undefined
): Promise<ShootPerson[]> {
	const [team, leaders] = await Promise.all([
		db
			.prepare(
				`SELECT kind, subject, name FROM team_members WHERE team = 'creative' AND revoked_at IS NULL`
			)
			.all<{ kind: string; subject: string; name: string | null }>(),
		listLeaders(db)
	]);
	const byRota = new Set(team.results.filter((t) => t.kind === 'rota').map((t) => low(t.subject)));
	const led = new Set(leaders.map((l) => low(l.rota)));
	const admins = new Set(parseEmails(adminEmails));
	const out: ShootPerson[] = [];
	// Signed in as a guest, so their spot is held under their sign-in id: address to shown name.
	const guests = new Map<string, string>();
	const onRoster = new Set<string>();
	for (const p of people) {
		const email = low(p.email);
		if (email) onRoster.add(email);
		if (!p.creativeRota && !byRota.has(low(p.rota))) continue;
		if (p.creativeRota || p.bandRota || isEligible(p) || led.has(low(p.rota)) || admins.has(email))
			out.push({ key: p.rota, name: p.rota });
		else if (email) guests.set(email, p.rota);
	}
	for (const t of team.results)
		if (t.kind === 'email' && !onRoster.has(low(t.subject)) && !admins.has(low(t.subject)))
			guests.set(low(t.subject), guestFirstName(t.name));
	if (guests.size) {
		const emails = [...guests.keys()];
		const { results } = await db
			.prepare(
				`SELECT id, lower(email) AS email FROM "user" WHERE lower(email) IN (${emails.map(() => '?').join(', ')})`
			)
			.bind(...emails)
			.all<{ id: string; email: string }>();
		for (const u of results) out.push({ key: `guest:${u.id}`, name: guests.get(u.email)! });
	}
	return out.toSorted((a, b) => a.name.localeCompare(b.name));
}
