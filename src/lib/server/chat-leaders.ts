// Chat leaders who are not on the Roster (docs/REFERENCE.md "Team chat", "Worship leads are chat leaders",
// 2026-12-05): a Worship leader off the Roster is base role `guest`, keyed `guest:<sign-in id>`
// (`personKey`), and has no team directory entry. Whoever the capability map says may oversee chat
// (`can(roles, 'chat.oversee')`, never a role name) still needs a chat person: this finds them from
// the live team rows and grants by email, through the one sign-in access rule (`accessByEmail`).
// Someone who has never signed in has no id yet and is left out until they do. It reads no chat_*
// table, adds nobody to /my/team and carries no contact detail.
import { can, type AnyRole } from '#lib/capabilities.js';
import { accessByEmail } from './sign-in-access.js';

export interface GuestLeader {
	/** `guest:<id>`: what `personKey` gives them. */
	key: string;
	/** The name typed on the Roles screen (or from the address); chat cuts it to first name and initial. */
	name: string;
	roles: AnyRole[];
}

/** Every signed-in, non-Roster person whose roles let them oversee chat. Never throws. */
export async function guestLeaders(db: D1Database, adminEmails?: string): Promise<GuestLeader[]> {
	try {
		const { results } = await db
			.prepare(
				`SELECT lower(trim(subject)) AS email, team || ':' || level AS role
				 FROM team_members WHERE kind = 'email' AND revoked_at IS NULL
				 UNION
				 SELECT lower(trim(subject)), role FROM role_grants WHERE kind = 'email' AND revoked_at IS NULL`
			)
			.all<{ email: string; role: string }>();
		// Only someone with a row that could give the capability is worth the full sign-in check (about
		// eight reads each): a band or choir member off the Roster never is. The check still decides.
		const maybe = new Set(
			results.filter((r) => r.email && can([r.role as AnyRole], 'chat.oversee')).map((r) => r.email)
		);
		const found = await Promise.all(
			[...maybe].map(async (email): Promise<GuestLeader | null> => {
				const acc = await accessByEmail(db, email, adminEmails);
				if (!acc || acc.role !== 'guest' || !can(acc.roles, 'chat.oversee')) return null;
				const u = await db
					.prepare(`SELECT id FROM "user" WHERE lower(email) = ? LIMIT 1`)
					.bind(email)
					.first<{ id: string }>();
				return u?.id ? { key: `guest:${u.id}`, name: acc.name, roles: acc.roles } : null;
			})
		);
		return found.filter((g) => g !== null);
	} catch (e) {
		console.error('chat guest leaders failed', (e as Error).message);
		return [];
	}
}
