// Courses and quizzes (an Academy view): every published course with your progress and the one
// to pick up again. Your rhythm and milestones are on Progress (docs/ACADEMY-PLAN.md phase 2).
// Only your own progress (personKey).
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { loadCourses } from '#lib/server/academy.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'guides.read', url);
	depends('rota:data');
	const { list, resume } = await loadCourses(env.DB, locals.roles, personKey(locals));
	return {
		courses: list,
		resume,
		passed: list.filter((c) => c.progress.passed).length
	};
};
