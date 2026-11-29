import { redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { getAuth } from '#lib/server/auth-instance.js';
import { removeForSession } from '#lib/server/push.js';
import { HINT_COOKIE } from '#lib/team-hint.js';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = ({ locals, url }) => ({
	signedIn: !!locals.user,
	done: url.searchParams.has('done')
});

export const actions: Actions = {
	default: async ({ request, url, cookies }) => {
		try {
			// Signing out takes this sign-in's notifications with it.
			const session = await getAuth(url.origin)
				.api.getSession({ headers: request.headers })
				.catch(() => null);
			if (session) await removeForSession(env.DB, session.session.id).catch(() => {});
			await getAuth(url.origin).api.signOut({ headers: request.headers });
		} catch {
			// No session to end: still signed out.
		}
		cookies.delete(HINT_COOKIE, { path: '/' });
		redirect(303, '/sign-out?done');
	}
};
