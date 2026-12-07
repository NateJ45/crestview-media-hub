// The home base's one entry point: `modulesFor` picks the modules a person gets, in the order
// their persona has them, dropping every module that has nothing to say. Pure, so the Roles
// preview, the tests and `/my` read the same code. docs/TEAMS-PLAN.md "Home base".
import { defOf } from './registry.js';
import {
	hasSundays,
	HIDDEN_ON_DAY,
	KEPT_ON_DUTY_DURING,
	LIVE_MODULES,
	ORDERS,
	personaOf
} from './persona.js';
import type { HomeInput, HomeModule } from './types.js';

export { personaOf, hasSundays } from './persona.js';
export { helloFor } from './greeting.js';
export { cellsFor, type PlacedCell, type LayoutFlags } from './layout.js';
export type * from './types.js';

export function modulesFor(input: HomeInput): HomeModule[] {
	// In the Creative workspace everyone, a leader too, gets the Creative home.
	const persona =
		input.person.workspace === 'creative'
			? input.data.next || hasSundays(input.person)
				? 'creative'
				: 'social'
			: personaOf(input.person);
	const live = input.data.live;
	// Sunday mode (docs/TEAMS-PLAN.md): on duty that morning, and in every `during` phase, the
	// resume card, the note, "new since" and invitations fold away; on duty while the service
	// is on, so does everything but the greeting, Sunday mode and the help door.
	const phase = input.phase ?? 'none';
	const duty = (input.sunday?.jobs.length ?? 0) > 0;
	const dutyNow = duty && (phase === 'arrive' || phase === 'during');
	const hidden = phase === 'during' || dutyNow ? HIDDEN_ON_DAY : [];
	const keepOnly = duty && phase === 'during' ? KEPT_ON_DUTY_DURING : null;
	const built = ORDERS[persona].flatMap((id) => {
		if (live && !LIVE_MODULES.includes(id)) return [];
		if (hidden.includes(id) || (keepOnly && !keepOnly.includes(id))) return [];
		const view = defOf(id)?.build(input, persona);
		if (!view) return [];
		// The station tile already says job, time and room: the ticket steps aside, the
		// cover asks and open jobs stay.
		if (view.kind === 'next' && dutyNow)
			return [{ id, view: { ...view, fold: 'ticket' as const } }];
		return [{ id, view }];
	});
	return oneLine(withoutRepeats(noteRises(resumeUp(built))), live);
}

/**
 * The greeting's line never says what the ticket right under it says: when the next Sunday's
 * ticket is drawn in full, the hello stands alone (2026-12-03 layout pass). With no ticket, a
 * folded one or a service on, the line stays.
 */
function oneLine(modules: HomeModule[], live: unknown): HomeModule[] {
	if (live) return modules;
	const ticket = modules.some((m) => m.view.kind === 'next' && !m.view.empty && !m.view.fold);
	if (!ticket) return modules;
	return modules.map((m) =>
		m.view.kind === 'greeting' && !m.view.welcome ? { ...m, view: { ...m.view, line: '' } } : m
	);
}

/**
 * A note nobody has read yet rises to sit under the greeting and the next Sunday, where a notice
 * banner belongs (Monzo, Notion); once read it folds to one line and sits in its own place in the
 * persona's order. The rest keep their order.
 */
function noteRises(modules: HomeModule[]): HomeModule[] {
	const i = modules.findIndex((m) => m.view.kind === 'note' && m.view.open);
	if (i < 0) return modules;
	const rest = modules.filter((_, k) => k !== i);
	const after = Math.max(
		rest.findIndex((m) => m.id === 'next'),
		rest.findIndex((m) => m.id === 'greeting')
	);
	return [...rest.slice(0, after + 1), modules[i], ...rest.slice(after + 1)];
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
