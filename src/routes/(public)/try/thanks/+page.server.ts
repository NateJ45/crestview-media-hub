// "Thank you, we've got it" is only true after a send, and the form's redirect always names
// the job. Opened bare (or with a made-up job) it goes to the form instead. The page is the form's
// own panel, so it reads the same page document: the steps a leader wrote carry on here.
import { redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { tryReceipt } from '#lib/components/site/helpers.js';
import { loadPage } from '#lib/server/public-pages.js';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = ({ url }) => {
	if (!tryReceipt(url.searchParams.get('job'), null)) redirect(307, '/try');
	return loadPage(env.DB, 'try');
};
