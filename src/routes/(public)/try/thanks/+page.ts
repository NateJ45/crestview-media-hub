// "Thank you, we've got it" is only true after a send, and the form's redirect always names
// the job. Opened bare (or with a made-up job) it goes to the form instead.
import { redirect } from '@sveltejs/kit';
import { tryReceipt } from '#lib/components/site/helpers.js';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ url }) => {
	if (!tryReceipt(url.searchParams.get('job'), null)) redirect(307, '/try');
};
