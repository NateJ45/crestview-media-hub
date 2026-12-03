// The home base's one entry point: `modulesFor` picks the modules a person gets, in the order
// their persona has them, dropping every module that has nothing to say. Pure, so the Roles
// preview, the tests and `/my` read the same code. docs/TEAMS-PLAN.md "Home base".
import { defOf } from './registry.js';
import { LIVE_MODULES, ORDERS, personaOf } from './persona.js';
import type { HomeInput, HomeModule } from './types.js';

export { personaOf, hasSundays } from './persona.js';
export { helloFor } from './greeting.js';
export { cellsFor, type PlacedCell, type LayoutFlags } from './layout.js';
export type * from './types.js';

export function modulesFor(input: HomeInput): HomeModule[] {
	const persona = personaOf(input.person);
	const live = input.data.live;
	return ORDERS[persona].flatMap((id) => {
		if (live && !LIVE_MODULES.includes(id)) return [];
		const view = defOf(id)?.build(input, persona);
		return view ? [{ id, view }] : [];
	});
}
