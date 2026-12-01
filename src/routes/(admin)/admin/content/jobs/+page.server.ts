// Job wording list (/admin/content/jobs): the six jobs, where each stands and who changed it
// last. Each opens its own editor. Layout guards do not cover loads or actions, so this
// checks 'pages.edit' itself.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { listJobs } from '#lib/server/job-wording.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	return { jobs: await listJobs(env.DB) };
};
