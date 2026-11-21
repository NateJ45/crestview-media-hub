// Every page gets This Sunday from the D1 copy of the rota (sidebar, home, Sunday, Watch),
// so the card moves on by itself each week. Falls back to the copy in hub.ts.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadPublicSunday } from '#lib/server/public-sunday.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ depends }) => {
	depends('rota:data');
	return { sunday: await loadPublicSunday(env.DB, todayIso()) };
};
