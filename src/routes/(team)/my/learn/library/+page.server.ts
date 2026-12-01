// The Library (docs/ACADEMY-PLAN.md phase 3): courses, guides, practice and Churchfront in one
// list with kind and job chips. Only the reader's own course progress (personKey); worship-only
// readers get their courses and the guides, no practice and no job chips.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { loadCourses } from '#lib/server/academy.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { buildTree, listPages } from '#lib/server/wiki.js';
import { flattenTree } from '#lib/wiki/reader.js';
import { libraryItems } from '#lib/academy-library.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'guides.read', url);
	depends('rota:data');
	const [courses, pages] = await Promise.all([
		loadCourses(env.DB, locals.roles, personKey(locals)),
		listPages(env.DB)
	]);
	// Course lessons are read inside their course, so they stay out of the guides here too.
	const tree = buildTree(pages.filter((p) => p.area !== 'course' && !p.archivedAt));
	return {
		items: libraryItems({
			courses: courses.list,
			guides: flattenTree(tree),
			practice: can(locals.roles, 'practice.play')
		}),
		resume: courses.resume,
		// The guide sections, for "Browse by section" beside the list.
		sections: tree.map((n) => ({ slug: n.slug, title: n.title })),
		jobChips: can(locals.roles, 'team.enter')
	};
};
