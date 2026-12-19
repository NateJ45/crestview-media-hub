// The Rota check was removed on 2026-12-09 (the hub is the rota master, so there is nothing to settle
// against the Sheet) and the address went to a plain "not found". A bookmark or an old email link
// now answers 308 to Many weeks, like its neighbour /admin/away. The query is dropped. The admin
// layout has already asked for `admin.enter`; the page itself reads and shows nothing.
import { redirect } from '@sveltejs/kit';
import { rotaCheckForward } from '#lib/leader-forwards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	redirect(308, rotaCheckForward());
};
