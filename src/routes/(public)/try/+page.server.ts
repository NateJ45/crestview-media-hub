// "Try a Sunday": the public sign-up form. It stores an enquiry in D1 for the
// coordinators to read on /admin, then asks the Sheet's script, in the background, to email
// the three coordinators. The visitor never waits on that and never sees it fail.
// A filled trap field, the Turnstile check (turnstile.ts), the per-sender limit and the daily
// cap keep bots out: none of those stores a row, so none of them can cause an email.
import { fail, redirect } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { isBandJob } from '#lib/band-jobs.js';
import { bandOn } from '#lib/server/band-rota.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import {
	ENQUIRY_JOBS,
	pickSunday,
	hashSender,
	saveEnquiry,
	validateEnquiry,
	type EnquiryJob
} from '#lib/server/enquiries.js';
import { coordinatorList } from '#lib/content/involved.js';
import { getCoordinatorNames } from '#lib/server/coordinator-names.js';
import { notifyCoordinators } from '#lib/server/enquiry-notify.js';
import { askFromEnquiry } from '#lib/server/guardians.js';
import { todayIso } from '#lib/server/db.js';
import { loadPublicLive } from '#lib/server/public-live.js';
import { loadPage } from '#lib/server/public-pages.js';
import {
	TOKEN_FIELD,
	TRY_REFUSED,
	TRY_UNREACHABLE,
	verifyTurnstile
} from '#lib/server/turnstile.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

const pickJob = (v: string | null, band: boolean): EnquiryJob =>
	(ENQUIRY_JOBS as readonly string[]).includes(v ?? '') && (band || !isBandJob(v))
		? (v as EnquiryJob)
		: 'any';

export const load: PageServerLoad = async ({ url }) => {
	const [page, band] = await Promise.all([
		loadPage(env.DB, 'try'),
		getHubSettings(env.DB).then(bandOn)
	]);
	return {
		...page,
		live: await loadPublicLive(env.DB, page.meta.blocks, todayIso()),
		job: pickJob(url.searchParams.get('job'), band),
		/** The Sunday picked on a shadow-a-Sunday tile (?sunday=yyyy-mm-dd), if it is a real one. */
		shadowSunday: pickSunday(url.searchParams.get('sunday'))
	};
};

export const actions: Actions = {
	default: async ({ request, url, getClientAddress }) => {
		const form = await request.formData();
		const text = (k: string) => String(form.get(k) ?? '').slice(0, 400);
		// The trap: a person never fills it. Answer as if it worked and store nothing.
		if (text('website').trim()) redirect(303, '/try/thanks?job=any');

		const values = {
			name: text('name'),
			contact: text('contact'),
			// Every ticked job (checkboxes share the name); at most one of each is kept.
			jobs: form
				.getAll('job')
				.slice(0, 10)
				.map((j) => String(j).slice(0, 20)),
			// Longer than the other fields: validateEnquiry says so above QUESTION_MAX.
			question: String(form.get('question') ?? '').slice(0, 2000)
		};
		const sunday = text('sunday');
		// Band choices only exist while bandRota is on: off, a posted one is dropped as if never ticked.
		if (!bandOn(await getHubSettings(env.DB)))
			values.jobs = values.jobs.filter((j) => !isBandJob(j));
		const checked = validateEnquiry({ ...values, job: '', sunday });
		if (!checked.ok) return fail(400, { values, errors: checked.errors });

		let ip = 'unknown';
		try {
			ip = getClientAddress();
		} catch {
			// No address (a local preview): everyone shares one bucket.
		}
		// The bot check, before the limits and before anything is stored. Fails closed: when
		// Siteverify cannot be reached nothing is stored and the visitor is asked to try again.
		const check = await verifyTurnstile(env, {
			token: form.get(TOKEN_FIELD),
			ip,
			action: 'signup',
			url
		});
		if (check === 'refused' || check === 'unreachable') {
			return fail(check === 'refused' ? 400 : 503, {
				values,
				problem: check === 'refused' ? TRY_REFUSED : TRY_UNREACHABLE
			});
		}
		const sender = await hashSender(ip, env.BETTER_AUTH_SECRET ?? 'local');
		const { result, saved } = await saveEnquiry(env.DB, checked.value, sender);
		// Only a row that was really stored: a repeat of the same contact sends nothing.
		if (saved) waitUntil(notifyCoordinators(env.DB, env, saved));
		// "This is for my child": a newly stored enquiry from an email address also leaves an ask for
		// the leaders to link the child (guardians.ts; a phone number cannot sign in, so none is made).
		if (saved && form.has('forChild')) {
			waitUntil(
				askFromEnquiry(
					env.DB,
					values.contact,
					form.get('childFirst'),
					checked.value.jobs.join(', ')
				).catch(() => undefined)
			);
		}
		if (result === 'limited') {
			return fail(429, {
				values,
				problem:
					'We have had a lot of these in the last hour, so this one was not sent. Please try again later, or find ' +
					coordinatorList(await getCoordinatorNames(env.DB)) +
					' after any service.'
			});
		}
		// The thank-you repeats the choice (job key and Sunday: neither is personal data). Both were
		// checked above, so the page can trust them only as far as it checks them again itself.
		const asked = new URLSearchParams({ job: checked.value.jobs.join(',') });
		if (checked.value.sunday) asked.set('sunday', checked.value.sunday);
		redirect(303, `/try/thanks?${asked}`);
	}
};
