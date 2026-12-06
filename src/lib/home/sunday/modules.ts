// The four phase modules of Sunday mode, registered like any other home module
// (`../registry.ts`). Each one draws only in its own phase (`input.phase`, from `homePhase`) and
// only when there is something to say, so with `teamFocus` off, or on an ordinary day, none of
// them exists. Pure.
import type { ModuleDef, ModuleId } from '../types.js';
import { sundayView, type SundayPhase } from './blocks.js';

function phaseModule(id: ModuleId, phase: SundayPhase): ModuleDef {
	return {
		id,
		build(input, persona) {
			if (input.phase !== phase || !input.sunday) return null;
			return sundayView(persona, phase, input.sunday, input.shootDay ?? null);
		}
	};
}

export const sundayEve = phaseModule('sunday-eve', 'eve');
export const sundayArrive = phaseModule('sunday-arrive', 'arrive');
export const sundayDuring = phaseModule('sunday-during', 'during');
export const sundayAfter = phaseModule('sunday-after', 'after');

/** The module id for a phase. */
export const SUNDAY_MODULE: Record<SundayPhase, ModuleId> = {
	eve: 'sunday-eve',
	arrive: 'sunday-arrive',
	during: 'sunday-during',
	after: 'sunday-after'
};
export const SUNDAY_IDS: readonly ModuleId[] = Object.values(SUNDAY_MODULE);
