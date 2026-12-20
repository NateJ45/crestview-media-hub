// Step two of signing in: type the 6-digit code from the email (or use its link instead).
import { fail, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { getAuth } from '#lib/server/auth-instance.js';
import { CODE_SECONDS } from '#lib/server/auth.js';
import { safeNext } from '#lib/server/access.js';
import { isChildAddress } from '#lib/server/guardians.js';
import { readForm, UNREADABLE_POST } from '#lib/server/read-form.js';
import {
	CODE_PROBLEMS,
	decodePending,
	encodePending,
	PENDING_COOKIE,
	requestSignIn,
	verifyCode,
	type Pending
} from '#lib/server/signin-code.js';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

export const prerender = false;

function pendingOf(cookies: RequestEvent['cookies']): Pending | null {
	const p = decodePending(cookies.get(PENDING_COOKIE));
	return p ? { ...p, next: safeNext(p.next, '/start') } : null;
}

function ipOf(getClientAddress: () => string) {
	try {
		return getClientAddress();
	} catch {
		return 'unknown';
	}
}

export const load: PageServerLoad = ({ locals, cookies, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const p = pendingOf(cookies);
	if (locals.user) redirect(303, p?.next ?? '/start');
	if (!p) redirect(303, '/sign-in');
	// A linked child's address is never shown (it is synthetic); the screen words it for a guardian.
	return {
		email: isChildAddress(p.email) ? '' : p.email,
		forChild: isChildAddress(p.email),
		shared: p.shared
	};
};

export const actions: Actions = {
	code: async ({ request, url, cookies, getClientAddress }) => {
		const p = pendingOf(cookies);
		if (!p) redirect(303, '/sign-in');
		const form = await readForm(request);
		if (!form) return fail(400, { problem: UNREADABLE_POST, locked: false });
		const r = await verifyCode(
			{
				auth: getAuth(url.origin),
				db: env.DB,
				ip: ipOf(getClientAddress),
				headers: request.headers
			},
			{ email: p.email, code: String(form.get('code') ?? ''), shared: p.shared }
		);
		if (!r.ok) {
			return fail(r.problem === 'limited' ? 429 : 400, {
				problem: CODE_PROBLEMS[r.problem],
				locked: r.problem === 'locked'
			});
		}
		cookies.delete(PENDING_COOKIE, { path: '/sign-in' });
		redirect(303, `/welcome?next=${encodeURIComponent(p.next)}`);
	},
	resend: async ({ request, url, cookies, getClientAddress }) => {
		const p = pendingOf(cookies);
		if (!p) redirect(303, '/sign-in');
		const r = await requestSignIn(
			{
				auth: getAuth(url.origin),
				db: env.DB,
				ip: ipOf(getClientAddress),
				headers: request.headers
			},
			{ ...p, child: isChildAddress(p.email) }
		);
		if (!r.ok) {
			return fail(r.problem === 'limited' ? 429 : 500, {
				problem: CODE_PROBLEMS[r.problem === 'limited' ? 'limited' : 'failed']
			});
		}
		cookies.set(PENDING_COOKIE, encodePending(p), {
			path: '/sign-in',
			httpOnly: true,
			sameSite: 'lax',
			secure: url.protocol === 'https:',
			maxAge: CODE_SECONDS + 60 * 10
		});
		return { resent: true };
	}
};
