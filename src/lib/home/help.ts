// Module 9, Something's wrong?: the one help door, for AV people (and coordinators). One row to
// /my/help, which holds the quick cards for the person's job, the guides and the problem form.
// Stays during a live run (it is one of the three modules that does). Pure.
import { can } from '#lib/capabilities.js';
import type { ModuleDef } from './types.js';

export const help: ModuleDef = {
	id: 'help',
	build({ person, data }) {
		// The Creative workspace's door goes to the kit bag and Creative help (/my/help/creative).
		if (person.workspace === 'creative')
			return can(person.roles, 'shoots.read') ? { kind: 'help', cards: 0, creative: true } : null;
		const av = person.teams.some((t) => t.team === 'av');
		const coordinator = can(person.roles, 'rota.read');
		if (!av && !coordinator) return null;
		if (!can(person.roles, 'gear.read')) return null;
		return { kind: 'help', cards: data.helpCards };
	}
};
