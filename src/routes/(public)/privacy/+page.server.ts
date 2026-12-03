// The privacy page: the published `privacy` document, or a 404. The code default is never shown
// to visitors: the page exists only once a person has published it (src/lib/server/privacy.ts).
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { livePrivacy } from '#lib/server/privacy.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const privacy = await livePrivacy(env.DB);
	if (!privacy) error(404, 'Not found');
	return { privacy };
};
