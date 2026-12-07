// Module 2, Your next Sunday and what to do: today's lead ticket, cover asks, open jobs and the
// later Sundays, regrouped (the page draws them with the same components as before). Shown to
// anyone with Sundays: a next Sunday or a planned first one, or an AV or photo or video job on
// the rota. A social poster with no Sundays never sees "No Sundays for you just yet": the card
// is not drawn at all. Pure.
import { hasSundays } from './persona.js';
import type { ModuleDef } from './types.js';

export const nextSunday: ModuleDef = {
	id: 'next',
	build({ person, data }) {
		if (data.next) return { kind: 'next', empty: false };
		// The Creative workspace leads with its rows instead; only cover asks and open jobs stay.
		if (person.workspace === 'creative')
			return hasSundays(person) ? { kind: 'next', empty: true, fold: 'ticket' } : null;
		// A job on the rota some time ago or ahead, but nothing coming: say so calmly.
		if (hasSundays(person) && !data.welcome) return { kind: 'next', empty: true };
		return null;
	}
};
