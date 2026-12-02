// The list pane beside a job's wording editor (ui/ListPane): the six jobs and where each
// stands. Never reads params, so moving between jobs does not run it again. Layout guards do
// not cover loads: this checks 'pages.edit' itself.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { listJobs } from '#lib/server/job-wording.js';
import type { LayoutServerLoad } from './$types';

const STATE = {
	code: { label: 'Built-in', tone: 'neutral' },
	live: { label: 'Live', tone: 'ok' },
	changes: { label: 'Changes', tone: 'warn' },
	draft: { label: 'Draft', tone: 'neutral' }
} as const;

export const load: LayoutServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	const jobs = await listJobs(env.DB);
	return {
		pane: jobs.map((j) => ({
			key: j.key,
			href: `/admin/content/jobs/${j.key}`,
			title: j.name,
			job: j.key,
			badge: STATE[j.state]
		}))
	};
};
