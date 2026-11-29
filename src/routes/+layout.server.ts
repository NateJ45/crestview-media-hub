// Every page gets This Sunday from the D1 copy of the rota (sidebar, home, Sunday, Watch),
// so the card moves on by itself each week. Falls back to the copy in hub.ts.
import { env } from 'cloudflare:workers';
import { hubHome } from '#lib/hub-home.js';
import { todayIso } from '#lib/server/db.js';
import { publicOrigin } from '#lib/server/origin.js';
import { loadPublicSunday } from '#lib/server/public-sunday.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ depends, locals, url }) => {
	depends('rota:data');
	return {
		/** The hub address from PUBLIC_ORIGIN, for canonical and Open Graph tags. */
		origin: publicOrigin(env, url),
		/** The realtime sidecar WebSocket address (REALTIME_URL), used by the signed-in areas. */
		realtimeUrl: env.REALTIME_URL,
		sunday: await loadPublicSunday(env.DB, todayIso()),
		/** Someone on the team is signed in. */
		signedIn: Boolean(locals.user && locals.rota),
		/** Their workspace home (church staff included), for the public pages' "Back to the hub". */
		hubHome: locals.user ? hubHome(locals.roles, '/') : null,
		/** The chosen look (cookie `theme`); null follows the device. */
		theme: locals.theme,
		/** The chosen text size (cookie `text`); null = Standard. */
		text: locals.text
	};
};
