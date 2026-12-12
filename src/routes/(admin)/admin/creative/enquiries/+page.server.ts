// The Creative desk's enquiry board is the one board now (docs/LEADER-PAGES-PLAN.md step 3): this
// address answers 308 there with the desk asked for, after its own guard, so an old bookmark or
// leaders' email still opens Creative's cards and an AV-only lead still gets a plain 404.
import { redirect } from '@sveltejs/kit';
import { requireLead } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireLead(locals, 'creative', url, 'enquiries.read');
	redirect(308, '/admin/enquiries?team=creative');
};
