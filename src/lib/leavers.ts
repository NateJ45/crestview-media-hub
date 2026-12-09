// Retiring leavers (docs/ROTA-MASTER-PLAN.md steps A0 and A6), as the Sheet's
// `retirePastLeavers_` does it: someone still On rota whose last Sunday is before today
// moves to "Not on rota". Pure: it says who, and never writes.
import type { Person } from '#lib/rota-types.js';

/** `today` is the church's date, yyyy-mm-dd. The last Sunday itself still counts as on. */
export function pastLeavers(people: Person[], today: string): Person[] {
	return people.filter((p) => p.status === 'On rota' && !!p.until && p.until < today);
}
