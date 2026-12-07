// The name a Creative write carries to the Sheet (docs/CREATIVE-SPLIT-PLAN.md step 2). The Sheet's
// script lets only Setup C10 names change the Schedule, the Training tab and the Roster, and a
// Creative lead is set on Roles, not in C10. Until step 5 moves the Creative rota into the hub, a
// Creative write the hub has already checked (a lead of Creative, a Photo or Video cell, Roster S)
// goes to the Sheet as the lead themself when they are in C10, else as the first C10 name, and the
// hub's audit row keeps the real person. The same pattern as "I can make it after all"
// (back-after-all.ts). Never used for an AV cell: those stay the caller's own name.
import { parseCoordinators } from './access.js';
import { getMeta, listPeople } from './db.js';

/** The `by` for a hub-checked Creative write: `rota` if Setup C10 names them, else the first C10 name. */
export async function sheetByFor(
	db: D1Database,
	rota: string | null | undefined
): Promise<string | null> {
	const [meta, people] = await Promise.all([getMeta(db), listPeople(db)]);
	// Setup C10 names (lower case), in the Roster's spelling where the Roster has them.
	const names = parseCoordinators(meta?.setup?.coordinators).map(
		(n) => people.find((p) => p.rota.toLowerCase() === n)?.rota ?? n
	);
	const lower = (rota ?? '').toLowerCase();
	if (rota && names.some((n) => n.toLowerCase() === lower)) return rota;
	return names[0] ?? null;
}
