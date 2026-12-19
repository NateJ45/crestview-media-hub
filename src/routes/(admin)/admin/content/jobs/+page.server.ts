// /admin/content/jobs moved onto Website and words (`/admin/content?show=jobs`, step 11, part 4).
// Same capability check as before, then a 308 with the query kept. The job editors stay.
import { redirect } from '@sveltejs/kit';
import { websiteWordsForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	redirect(308, websiteWordsForward(url, 'jobs'));
};
