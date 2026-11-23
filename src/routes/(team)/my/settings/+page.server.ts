// Settings (/my/settings): appearance and text size (the shared ThemeChoice and TextSizeChoice),
// the calendar feed, the devices this person is signed in on with "Sign out other devices", and
// "Show Get set up again". Gated like the team area (team.enter); the person is always
// locals.rota and locals.user, never a form field.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { getAuth } from '#lib/server/auth-instance.js';
import { feedLinks } from '#lib/server/calendar-feed.js';
import { audit } from '#lib/server/db.js';
import { listDevices } from '#lib/server/devices.js';
import { firstRunFor, resetFirstRun } from '#lib/server/first-run.js';
import { requireCan } from '#lib/server/guards.js';
import { showFirstRun } from '#lib/first-run.js';
import type { Actions, PageServerLoad } from './$types';

async function currentSessionId(origin: string, headers: Headers): Promise<string | null> {
	try {
		const s = await getAuth(origin).api.getSession({ headers });
		return s?.session.id ?? null;
	} catch {
		return null;
	}
}

export const load: PageServerLoad = async ({ locals, url, request }) => {
	const { rota } = requireCan(locals, 'team.enter', url);
	const userId = locals.user?.id ?? '';
	const [links, firstRun, current] = await Promise.all([
		feedLinks(env, env.DB, rota, url),
		firstRunFor(env.DB, rota).catch(() => ({ done: [], dismissed: false })),
		currentSessionId(url.origin, request.headers)
	]);
	const devices = userId ? await listDevices(env.DB, userId, current).catch(() => []) : [];
	return {
		links,
		devices,
		setupShowing: showFirstRun(firstRun, !!links)
	};
};

export const actions: Actions = {
	signOutOthers: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		try {
			await getAuth(url.origin).api.revokeOtherSessions({ headers: request.headers });
		} catch {
			return fail(400, {
				message: 'That did not work. Sign out and in again on this device, then try once more.'
			});
		}
		await audit(env.DB, rota, 'signOutOtherDevices', {});
		return { message: 'Signed out of your other devices.' };
	},
	resetSetup: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		await resetFirstRun(env.DB, rota);
		return { message: 'Get set up is back on My Sundays.' };
	}
};
