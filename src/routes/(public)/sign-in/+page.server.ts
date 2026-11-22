import { fail, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { getAuth } from '#lib/server/auth-instance.js';
import { CODE_SECONDS } from '#lib/server/auth.js';
import { cleanEmail, safeNext } from '#lib/server/access.js';
import { encodePending, PENDING_COOKIE, requestSignIn } from '#lib/server/signin-code.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = ({ locals, url }) => {
	const next = safeNext(url.searchParams.get('next'));
	if (locals.user) redirect(303, next);
	return { next, linkProblem: url.searchParams.has('error') };
};

export const actions: Actions = {
	default: async ({ request, url, cookies, getClientAddress }) => {
		const form = await request.formData();
		const typed = String(form.get('email') ?? '');
		const next = safeNext(String(form.get('next') ?? ''));
		const shared = form.get('shared') === 'yes';
		const email = cleanEmail(typed);
		if (!email) {
			return fail(400, {
				email: typed,
				shared,
				problem: 'That does not look like an email address.'
			});
		}
		let ip = 'unknown';
		try {
			ip = getClientAddress();
		} catch {
			// No address (a local preview): everyone shares one bucket.
		}
		// Answers the same whether or not the email is on the Roster (auth.ts decides).
		const r = await requestSignIn(
			{ auth: getAuth(url.origin), db: env.DB, ip, headers: request.headers },
			{ email, next, shared }
		);
		if (!r.ok) {
			return fail(r.problem === 'limited' ? 429 : 500, {
				email: typed,
				shared,
				problem:
					r.problem === 'limited'
						? 'Too many tries in a row. Please wait ten minutes, then try again.'
						: 'Something went wrong on our side. Please try again in a minute.'
			});
		}
		// The code screen needs to know the address; it stays in an http-only cookie, never a URL.
		cookies.set(PENDING_COOKIE, encodePending({ email, next, shared }), {
			path: '/sign-in',
			httpOnly: true,
			sameSite: 'lax',
			secure: url.protocol === 'https:',
			maxAge: CODE_SECONDS + 60 * 10
		});
		redirect(303, '/sign-in/code');
	}
};
