// The Library (docs/ACADEMY-PLAN.md phase 3): courses, guides, practice and Churchfront in one
// list with kind and job chips. Only the reader's own course progress (personKey); worship-only
// readers get their courses and the guides, no practice and no job chips.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { academyJobs, loadCourses } from '#lib/server/academy.js';
import { requireAcademy } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { drillResults } from '#lib/server/practice.js';
import { workspaceFor } from '#lib/server/nav-team.js';
import { buildTree, listPages } from '#lib/server/wiki.js';
import { flattenTree } from '#lib/wiki/reader.js';
import { libraryItems, type ShelfTeam } from '#lib/academy-library.js';
import { TEAM_IDS, parseTeamRole } from '#lib/teams.js';
import { readingFor } from '#lib/server/reading.js';
import type { PageServerLoad } from './$types';

const HERE = '/my/learn/library';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireAcademy(locals, url);
	depends('rota:data');
	const guidesOn = can(locals.roles, 'guides.read');
	const practice = can(locals.roles, 'practice.play');
	const [courses, pages, reading, drills] = await Promise.all([
		loadCourses(env.DB, locals.roles, personKey(locals)),
		listPages(env.DB),
		// Your own reading, for the guides' "37% read" (docs/REFERENCE.md "Reading progress").
		guidesOn ? readingFor(env.DB, personKey(locals)).catch(() => null) : null,
		// Your own passed drills, for their rows' "Passed"; a failed read only leaves the word off.
		practice ? drillResults(env.DB, personKey(locals)).catch(() => []) : []
	]);
	// Course lessons are read inside their course, so they stay out of the guides here too.
	// Someone with the Academy but not the guides (a Creative member or a teen off the rota) sees
	// their courses only, never the guide titles.
	const tree = guidesOn ? buildTree(pages.filter((p) => p.area !== 'course' && !p.archivedAt)) : [];
	// Your own jobs (learning, trained or a step ticked) put their shelves first. Team only; a
	// failed read just leaves the usual order.
	const team = can(locals.roles, 'team.enter') && locals.rota;
	// Read together with the workspace below: neither needs the other.
	const minePromise = team
		? academyJobs(env.DB, locals.rota as string, pages, courses.list)
				.then((jobs) => jobs.filter((j) => j.mine).map((j) => j.job))
				.catch(() => [])
		: Promise.resolve([]);
	// Your own teams (team roles; on the rota only), so other teams' shelves sit under
	// "Other teams" after yours. Coordinators with no team of their own see no split.
	const held = new Set(locals.roles.map((r) => parseTeamRole(r)?.team));
	// In one of two team workspaces (AV Team, Creative) the split follows the workspace instead:
	// that team's shelves first, the other team's under "Other teams".
	// The path is written out, not read from `url`: reading `url.pathname` here made SvelteKit
	// run this load again on every kind or job chip (`?kind=`, `?job=`), which only re-slice the
	// list the page already holds (docs/PERFORMANCE.md "Academy and guides, 2026-12-05").
	const [mine, workspace] = await Promise.all([
		minePromise,
		team
			? workspaceFor(env.DB, { roles: locals.roles, person: personKey(locals) }, HERE)
			: undefined
	]);
	// Off the rota too (flow audit 2026-12-11, Creative 2): a Creative member's Photo and Video
	// shelves come first, never another team's.
	const myTeams: ShelfTeam[] = workspace
		? [workspace]
		: TEAM_IDS.filter((t): t is ShelfTeam => t !== 'youth' && held.has(t));
	return {
		mine,
		myTeams,
		// What a course card shows, by slug.
		courses: courses.list.map((c) => ({
			slug: c.slug,
			level: c.level,
			lessons: c.lessons,
			minutes: c.minutes,
			tone: c.tone,
			jobLabel: c.jobLabel,
			progress: c.progress
		})),
		items: libraryItems({
			courses: courses.list,
			guides: flattenTree(tree),
			practice,
			reading: reading?.byPage,
			passed: new Set(drills.filter((d) => d.firstPassAt).map((d) => d.drill))
		}),
		resume: courses.resume,
		// The guide sections, for "Browse by section" beside the list.
		sections: tree.map((n) => ({ slug: n.slug, title: n.title })),
		jobChips: can(locals.roles, 'team.enter')
	};
};
