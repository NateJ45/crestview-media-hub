// "Try a Sunday": the public sign-up form. It stores an enquiry in D1 for the
// coordinators to read on /admin. It never emails anyone and never touches the Sheet.
// A filled trap field, the per-sender limit and the daily cap keep bots out.
import { fail, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import {
	ENQUIRY_JOBS,
	addEnquiry,
	hashSender,
	validateEnquiry,
	type EnquiryJob
} from '#lib/server/enquiries.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

const pickJob = (v: string | null): EnquiryJob =>
	(ENQUIRY_JOBS as readonly string[]).includes(v ?? '') ? (v as EnquiryJob) : 'any';

export const load: PageServerLoad = ({ url }) => ({ job: pickJob(url.searchParams.get('job')) });

export const actions: Actions = {
	default: async ({ request, getClientAddress }) => {
		const form = await request.formData();
		const text = (k: string) => String(form.get(k) ?? '').slice(0, 400);
		// The trap: a person never fills it. Answer as if it worked and store nothing.
		if (text('website').trim()) redirect(303, '/try/thanks');

		const values = { name: text('name'), contact: text('contact'), job: text('job') };
		const checked = validateEnquiry(values);
		if (!checked.ok) return fail(400, { values, errors: checked.errors });

		let ip = 'unknown';
		try {
			ip = getClientAddress();
		} catch {
			// No address (a local preview): everyone shares one bucket.
		}
		const sender = await hashSender(ip, env.BETTER_AUTH_SECRET ?? 'local');
		const result = await addEnquiry(env.DB, checked.value, sender);
		if (result === 'limited') {
			return fail(429, {
				values,
				problem:
					'We have had a lot of these in the last hour, so this one was not sent. Please try again later, or find Nathan, Josh or Jess after any service.'
			});
		}
		redirect(303, '/try/thanks');
	}
};
