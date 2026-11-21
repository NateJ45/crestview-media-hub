import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { getAuth } from '#lib/server/auth-instance.js';
import { cleanEmail, safeNext } from '#lib/server/access.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = ({ locals, url }) => {
	const next = safeNext(url.searchParams.get('next'));
	if (locals.user) redirect(303, next);
	return { next, linkProblem: url.searchParams.has('error') };
};

export const actions: Actions = {
	default: async ({ request, url }) => {
		const form = await request.formData();
		const typed = String(form.get('email') ?? '');
		const next = safeNext(String(form.get('next') ?? ''));
		const email = cleanEmail(typed);
		if (!email) {
			return fail(400, { email: typed, problem: 'That does not look like an email address.' });
		}
		try {
			// Answers the same whether or not the email is on the Roster (auth.ts decides).
			await getAuth(url.origin).api.signInMagicLink({
				body: {
					email,
					callbackURL: `/welcome?next=${encodeURIComponent(next)}`,
					newUserCallbackURL: `/welcome?next=${encodeURIComponent(next)}`,
					errorCallbackURL: '/sign-in?error=link'
				},
				headers: request.headers
			});
		} catch (e) {
			if (e instanceof APIError && e.statusCode === 429) {
				return fail(429, {
					email: typed,
					problem: 'Too many tries in a row. Please wait ten minutes, then try again.'
				});
			}
			console.error('[sign-in] magic link request failed', (e as Error).message);
			return fail(500, {
				email: typed,
				problem: 'Something went wrong on our side. Please try again in a minute.'
			});
		}
		redirect(303, '/sign-in/check-email');
	}
};
