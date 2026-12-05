// One guide: parsed on the server so the browser only renders it. Unknown or archived
// guides are a 404, except that guide editors can still open an archived one (with a notice).
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { can } from '#lib/server/access.js';
import { canEditGuideIn } from '#lib/worship-access.js';
import { assetIdsIn, assetSizes, getPageBySlug } from '#lib/server/wiki.js';
import { liveCourseFor } from '#lib/server/courses.js';
import { libraryForGuide, seesPrivate } from '#lib/server/library.js';
import { personKey } from '#lib/server/person-key.js';
import { readingOf } from '#lib/server/reading.js';
import { parseWiki } from '#lib/editor/markdown.js';
import { guideTrainer, mayOpenTrainers } from '#lib/trainers.js';
import { breadcrumb, findNode, prevNext } from '#lib/wiki/reader.js';
import type { PageServerLoad } from './$types';

async function courseOpen(roles: App.Locals['roles'], slug: string): Promise<boolean> {
	const m = /^learn\/([^/]+)\//.exec(slug);
	return !!m && !!(await liveCourseFor(env.DB, roles, m[1]));
}

export const load: PageServerLoad = async ({ params, parent, locals }) => {
	const { tree } = await parent();
	// Guide editors, and the worship leader for the worship area only (canEditGuideIn).
	const mayEdit = can(locals.roles, 'worship.guides');
	const full = await getPageBySlug(env.DB, params.slug, { includeArchived: mayEdit });
	if (!full) error(404, 'We could not find that guide. It may have moved.');
	const canEdit = canEditGuideIn(locals.roles, full.area);
	if (full.archivedAt && !canEdit) error(404, 'We could not find that guide. It may have moved.');
	// A course lesson (learn/<course>/<lesson>) opens here only for someone its course is open to
	// (courseVisibleTo, the same rule as /my/learn), and only while the course is live. Guide
	// editors keep reaching it to edit.
	if (full.area === 'course' && !mayEdit && !(await courseOpen(locals.roles, full.slug))) {
		error(404, 'We could not find that guide. It may have moved.');
	}

	const { body, ...page } = full;
	const node = findNode(tree, page.id);
	const { prev, next } = prevNext(tree, page.id);
	const track = page.area !== 'course' && !page.archivedAt && can(locals.roles, 'guides.read');
	return {
		page,
		doc: parseWiki(body),
		// A rough reading time for the header (200 words a minute, at least one).
		minutes: Math.max(1, Math.round(body.split(/\s+/).filter(Boolean).length / 200)),
		// Picture sizes, so each picture keeps its space while it loads.
		sizes: await assetSizes(env.DB, assetIdsIn(body)),
		crumbs: breadcrumb(tree, page.id),
		children: (node?.children ?? []).map(({ children: below, ...c }) => ({
			...c,
			count: below.length
		})),
		prev,
		next,
		archived: !!page.archivedAt,
		// "Source documents": only for people who have the library, and only what they may see.
		sources: can(locals.roles, 'library.read')
			? await libraryForGuide(env.DB, page.slug, { priv: seesPrivate(locals.roles) })
			: [],
		canEdit,
		// Your own reading of this guide (docs/REFERENCE.md "Reading progress"). Not for a course lesson
		// opened here (it is tracked inside its course), an archived guide, or someone without
		// the guides.
		track,
		reading: track ? await readingOf(env.DB, personKey(locals), page.id).catch(() => null) : null,
		// One "Open the ... trainer" link in the aside for a guide about a trainer's screen, for
		// people who may open the trainers. The guide's own words are never touched.
		trainer: mayOpenTrainers(locals.roles)
			? guideTrainer({ area: full.area, jobs: full.jobs, title: full.title, body })
			: null
	};
};
