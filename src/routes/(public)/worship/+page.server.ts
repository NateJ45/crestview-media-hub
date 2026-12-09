// The public worship page's blocks (src/lib/content/pages/worship.ts). Dark until the hub's
// `bandRota` setting is on (src/lib/worship-public.ts): off, it is the old temporary 307 to the
// signed-in workspace, so a bookmark to /worship still lands somewhere useful.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { worshipRootTo } from '#lib/content/moved.js';
import { todayIso } from '#lib/server/db.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { loadPublicLive } from '#lib/server/public-live.js';
import { loadPage } from '#lib/server/public-pages.js';
import { worshipPublicOn } from '#lib/worship-public.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, url }) => {
	depends('rota:data');
	if (!worshipPublicOn(await getHubSettings(env.DB))) redirect(307, worshipRootTo(url.search));
	const page = await loadPage(env.DB, 'worship');
	return { ...page, live: await loadPublicLive(env.DB, page.meta.blocks, todayIso()) };
};
