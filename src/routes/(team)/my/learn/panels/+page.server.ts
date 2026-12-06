// The panel trainers' list (DESIGN.md "Panel trainers"): one card a panel. Same guard as the sound
// desk trainer (`practice.play`); never a tab of its own, it sits in the Academy Library.
import { requireCan } from '#lib/server/guards.js';
import { PANELS } from '#lib/panels/index.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'practice.play', url);
	return {
		panels: PANELS.map((p) => ({
			id: p.id,
			name: p.name,
			line: p.line,
			controls: p.controls.length
		}))
	};
};
