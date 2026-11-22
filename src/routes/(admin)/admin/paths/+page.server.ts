// The four learning paths, one per job, with whether each is published yet.
import { env } from 'cloudflare:workers';
import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
import { getBySlug } from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { PATH_KIND, docSteps, livePath } from '#lib/server/training-paths.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'training.edit', url);
	const paths = await Promise.all(
		TRAINING_JOBS.map(async (job) => {
			const [doc, live] = await Promise.all([
				getBySlug(env.DB, PATH_KIND, job),
				livePath(env.DB, job)
			]);
			return {
				job,
				label: TRAINING_INFO[job].job,
				tone: TRAINING_INFO[job].tone,
				title: doc?.title ?? live.title,
				steps: doc ? docSteps(doc).length : live.steps.length,
				status: doc?.status ?? null,
				hasChanges: doc?.hasChanges ?? false,
				updatedBy: doc?.updatedBy ?? null,
				updatedAt: doc?.updatedAt ?? null
			};
		})
	);
	return { paths };
};
