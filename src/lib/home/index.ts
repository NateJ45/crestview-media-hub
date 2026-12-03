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
	const built = ORDERS[persona].flatMap((id) => {
		if (live && !LIVE_MODULES.includes(id)) return [];
		const view = defOf(id)?.build(input, persona);
		return view ? [{ id, view }] : [];
	});
	return withoutRepeats(resumeUp(built));
}

/**
 * Something unfinished is what a person most wants on home: whenever the resume card has an
 * item it rides up to just under the ticket (or the greeting), whatever the persona's order.
 */
function resumeUp(modules: HomeModule[]): HomeModule[] {
	const i = modules.findIndex((m) => m.view.kind === 'resume' && m.view.resume);
	if (i < 0) return modules;
	const rest = modules.filter((_, k) => k !== i);
	const at = rest.findIndex((m) => m.id === 'next');
	const after = at >= 0 ? at : rest.findIndex((m) => m.id === 'greeting');
	rest.splice(after + 1, 0, modules[i]);
	return rest;
}

/**
 * "Your team this week" does not say again what "New since your last visit" already lists:
 * a joiner named there is dropped from the week card, and a card left with nothing
 * is not drawn.
 */
function withoutRepeats(modules: HomeModule[]): HomeModule[] {
	const since = modules.find((m) => m.view.kind === 'new-since')?.view;
	if (!since || since.kind !== 'new-since') return modules;
	const listed = new Set(since.items.map((it) => it.kind));
	const drop = new Set<string>();
	if (listed.has('people')) drop.add('welcomed');
	if (!drop.size) return modules;
	return modules.flatMap((m) => {
		if (m.view.kind !== 'team-week') return [m];
		const blocks = m.view.blocks.filter((b) => !drop.has(b.type));
		return blocks.length ? [{ ...m, view: { ...m.view, blocks } }] : [];
	});
}
