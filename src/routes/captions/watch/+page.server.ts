// The watch caption view (docs/CAPTIONS-PLAN.md). Signed in with live.follow, or a link token of this
// kind; anyone else is sent to sign in (watch) or gets a plain 404 (obs has nobody to sign in).
import { env } from 'cloudflare:workers';
import { error, redirect } from '@sveltejs/kit';
import { mayWatch } from '#lib/server/captions-access.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const token = url.searchParams.get('t');
	if (!(await mayWatch(env.DB, env.LINK_SECRET, locals, token, ['watch']))) {
		if ('watch' === 'watch' && !locals.user)
			redirect(303, `/sign-in?next=${encodeURIComponent(url.pathname)}`);
		error(404, 'Not found');
	}
	return { token };
};
