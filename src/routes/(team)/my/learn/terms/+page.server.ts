// The glossary, A to Z (docs/REFERENCE.md "Glossary"): every published term with its meaning, so a card's
// "All terms" link and search results land on one plain page. Terms come from the root layout
// (published over the code default); this load only checks the person may use the Academy.
import { requireAcademy } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireAcademy(locals, url);
	return {};
};
