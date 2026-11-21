import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { overviewData } from '#lib/server/admin-data.js';
import { ENQUIRY_JOB_WORDS, listEnquiries, setEnquiryStatus } from '#lib/server/enquiries.js';
import { todayIso } from '#lib/server/db.js';
import { requireRole } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	const [overview, waiting] = await Promise.all([
		overviewData(env.DB, todayIso()),
		// "Try a Sunday" sign-ups nobody has answered yet (coordinators only: the layout guards).
		listEnquiries(env.DB, { status: 'new', limit: 20 })
	]);
	const enquiries = waiting.map((e) => ({
		id: String(e.id),
		name: e.name,
		contact: e.contact,
		job: ENQUIRY_JOB_WORDS[e.job] ?? e.job,
		when: e.createdAt,
		// Did the email to the three coordinators go? '' = it was never tried.
		emailed:
			e.notify === 'sent' ? 'Coordinators emailed' : e.notify === 'failed' ? 'Email not sent' : ''
	}));
	return { ...overview, enquiries };
};

export const actions: Actions = {
	// Layout loads do not guard form actions, so check the role here too.
	enquiryDone: async ({ request, locals, url }) => {
		const { rota } = requireRole(locals, 'coordinator', url);
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0) return fail(400, { message: 'No enquiry given.' });
		// Kept, not deleted: it only leaves the "to answer" list.
		const ok = await setEnquiryStatus(env.DB, id, 'contacted', rota);
		return ok ? { ok: true } : fail(404, { message: 'That enquiry is not there any more.' });
	}
};
