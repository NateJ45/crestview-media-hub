// An account ahead of the first sign-in for someone off the Roster on the Worship team
// (docs/REFERENCE.md "Worship band rota", Band people off the Roster). A band seat, a choir place
// and an event place are keyed `guest:<sign-in id>`, so without this a leader could not seat
// someone until they had signed in. The row is the one Better Auth would make at that first sign-in
// (same id shape, the name from the team row, emailVerified 0 until they sign in): their sign-in
// then finds it by address and keeps the id. It sends nothing and opens no session; "Signed in"
// times come from sessions, so they still show "Not signed in yet".

const ALNUM = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** A 32-character id like Better Auth's own. */
export function accountId(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(32));
	return [...bytes].map((b) => ALNUM[b % ALNUM.length]).join('');
}

/** Make the account for this address if there is none. One write at most; never throws. */
export async function ensureWorshipAccount(
	db: D1Database,
	email: string,
	name: string | null,
	now = new Date()
): Promise<void> {
	const address = email.trim().toLowerCase();
	if (!address.includes('@')) return;
	const at = now.toISOString();
	try {
		await db
			.prepare(
				`INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt)
				 SELECT ?1, ?2, ?3, 0, NULL, ?4, ?4
				 WHERE NOT EXISTS (SELECT 1 FROM "user" WHERE lower(email) = ?3)`
			)
			.bind(accountId(), name?.trim() || address, address, at)
			.run();
	} catch (e) {
		// The team row stands without it: the person is pickable once they sign in, as before.
		console.error('[worship] account not made', (e as Error).name);
	}
}
