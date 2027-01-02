import { fail, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { getAuth } from '#lib/server/auth-instance.js';
import { CODE_SECONDS } from '#lib/server/auth.js';
import { cleanEmail, safeNext } from '#lib/server/access.js';
import {
	childSignInAddress,
	encodePending,
	PENDING_COOKIE,
	requestSignIn
} from '#lib/server/signin-code.js';
import { cleanChildFirst } from '#lib/server/guardians.js';
import { readForm, UNREADABLE_POST } from '#lib/server/read-form.js';
import { SIGNIN_PROBLEM, TOKEN_FIELD, verifyTurnstile } from '#lib/server/turnstile.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = ({ locals, url }) => {
	const next = safeNext(url.searchParams.get('next'), '/start');
	if (locals.user) redirect(303, next);
	return { next, linkProblem: url.searchParams.has('error') };
};

export const actions: Actions = {
	default: async ({ request, url, cookies, getClientAddress }) => {
		const form = await readForm(request);
		if (!form)
			return fail(400, { email: '', child: '', via: '', shared: false, problem: UNREADABLE_POST });
		const typed = String(form.get('email') ?? '');
		const next = safeNext(String(form.get('next') ?? ''), '/start');
		const shared = form.get('shared') === 'yes';
		// "My guardian gets my emails": the email field holds the guardian's address and the `child` field (its presence marks this way in) the
		// child's first name. Only the shape is checked here; a match is never revealed.
		const viaGuardian = form.has('child');
		const childTyped = String(form.get('child') ?? '');
		const childName = viaGuardian ? cleanChildFirst(childTyped) : null;
		const email = cleanEmail(typed);
		if (!email || (viaGuardian && !childName)) {
			return fail(400, {
				email: typed,
				child: childTyped,
				via: viaGuardian ? 'guardian' : '',
				shared,
				problem: !email
					? typed.trim()
						? 'That does not look like an email address.'
						: viaGuardian
							? "Type your guardian's email address."
							: 'Type the email your team has for you.'
					: 'Type your first name, the way it is on the schedule.'
			});
		}
		let ip = 'unknown';
		try {
			ip = getClientAddress();
		} catch {
			// No address (a local preview): everyone shares one bucket.
		}
		// The bot check (turnstile.ts), before the limits and before any email. A refusal reads
		// exactly like any other problem sending the code. If Siteverify cannot be reached the
		// post goes on: the per-email and per-network limits still hold, and a Cloudflare fault
		// must not lock the team out on a Sunday morning.
		const check = await verifyTurnstile(env, {
			token: form.get(TOKEN_FIELD),
			ip,
			action: 'signin',
			url
		});
		if (check === 'refused') {
			return fail(500, {
				email: typed,
				child: childTyped,
				via: viaGuardian ? 'guardian' : '',
				shared,
				problem: SIGNIN_PROBLEM
			});
		}
		// Answers the same whether or not the email is on the Roster (auth.ts decides).
		// A guardian sign-in goes on with the child's own address (or a decoy): the same screen either way.
		const who = childName ? await childSignInAddress(env.DB, email, childName) : email;
		const r = await requestSignIn(
			{ auth: getAuth(url.origin), db: env.DB, ip, headers: request.headers },
			{ email: who, next, shared, child: !!childName }
		);
		if (!r.ok) {
			return fail(r.problem === 'limited' ? 429 : 500, {
				email: typed,
				child: childTyped,
				via: viaGuardian ? 'guardian' : '',
				shared,
				problem:
					r.problem === 'limited'
						? 'Too many tries in a row. Please wait ten minutes, then try again.'
						: SIGNIN_PROBLEM
			});
		}
		// The code screen needs to know the address; it stays in an http-only cookie, never a URL.
		cookies.set(PENDING_COOKIE, encodePending({ email: who, next, shared }), {
			path: '/sign-in',
			httpOnly: true,
			sameSite: 'lax',
			secure: url.protocol === 'https:',
			maxAge: CODE_SECONDS + 60 * 10
		});
		redirect(303, '/sign-in/code');
	}
};
