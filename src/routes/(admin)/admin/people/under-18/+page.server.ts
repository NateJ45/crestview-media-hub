// Under 18s is a part of Safeguarding (/admin/people/safeguarding?view=under-18). This address keeps its
// query and forwards there; it checks what it always checked (`minors.read`), and the page it lands on
// checks again.
import { redirect } from '@sveltejs/kit';
import { under18Forward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'minors.read', url);
	redirect(308, under18Forward(url));
};
