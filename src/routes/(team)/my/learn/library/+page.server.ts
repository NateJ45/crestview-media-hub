// The Library (docs/ACADEMY-PLAN.md phase 3): courses, guides, practice and Churchfront in one
// list with kind and job chips. Only the reader's own course progress (personKey); worship-only
// readers get their courses and the guides, no practice and no job chips.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { loadCourses } from '#lib/server/academy.js';
import { requireAcademy } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { buildTree, listPages } from '#lib/server/wiki.js';
import { flattenTree } from '#lib/wiki/reader.js';
import { libraryItems } from '#lib/academy-library.js';
import { readingFor } from '#lib/server/reading.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireAcademy(locals, url);
	depends('rota:data');
	const guidesOn = can(locals.roles, 'guides.read');
	const [courses, pages, reading] = await Promise.all([
		loadCourses(env.DB, locals.roles, personKey(locals)),
		listPages(env.DB),
		// Your own reading, for the guides' "37% read" (README "Reading progress").
		guidesOn ? readingFor(env.DB, personKey(locals)).catch(() => null) : null
	]);
	// Course lessons are read inside their course, so they stay out of the guides here too.
	// Someone with the Academy but not the guides (a Creative member or a teen off the rota) sees
	// their courses only, never the guide titles.
	const tree = guidesOn ? buildTree(pages.filter((p) => p.area !== 'course' && !p.archivedAt)) : [];
	return {
		items: libraryItems({
			courses: courses.list,
			guides: flattenTree(tree),
			practice: can(locals.roles, 'practice.play'),
			reading: reading?.byPage
		}),
		resume: courses.resume,
		// The guide sections, for "Browse by section" beside the list.
		sections: tree.map((n) => ({ slug: n.slug, title: n.title })),
		jobChips: can(locals.roles, 'team.enter')
	};
};
