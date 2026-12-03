// The one rule for finding a person's row on the Training tab (TEAM-AUDIENCES-PLAN finding 3).
// The Sheet's Training names are typed by hand, so some rows carry the full name and some the
// rota name. Full name wins, then rota name; both are compared trimmed and ignoring case.
// Used by the Academy, profiles and the directory (`server/training-paths.ts` re-exports it)
// and by derived team membership (`server/team-members.ts`), so they always agree.

const key = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

export function trainingRow<T extends { name: string }>(
	training: readonly T[],
	person: { rota: string; full?: string | null }
): T | undefined {
	const full = key(person.full);
	const rota = key(person.rota);
	return (
		(full ? training.find((t) => key(t.name) === full) : undefined) ??
		(rota ? training.find((t) => key(t.name) === rota) : undefined)
	);
}
