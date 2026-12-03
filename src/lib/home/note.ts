// Module 4, a note from the coordinators: one short card, never a modal. It opens by itself
// once per version (the person's `note` mark is not this version yet), then folds to the one
// line "Read the note again". The tours off switch keeps it folded: it stays readable but
// never unfolds on its own. Shown to everyone with a team (and to coordinators). Not drawn
// during a live run or when there is no note. Pure.
import { can } from '#lib/capabilities.js';
import { noteOpens } from '#lib/coordinator-note.js';
import type { ModuleDef } from './types.js';

export const note: ModuleDef = {
	id: 'note',
	build({ person, data }) {
		const n = data.note;
		if (!n || data.live) return null;
		if (!person.teams.length && !can(person.roles, 'rota.read')) return null;
		return {
			kind: 'note',
			title: n.title,
			body: n.body,
			version: n.version,
			open: noteOpens(n, n.read ? n.version : null, !!data.toursOff)
		};
	}
};
