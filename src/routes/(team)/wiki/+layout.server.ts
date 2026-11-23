// The guides: every live guide as a tree (no bodies), for the sidebar and the home page.
// The (team) layout above has already checked the person is on the team.
import { env } from 'cloudflare:workers';
import { buildTree, listPages } from '#lib/server/wiki.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async () => {
	// Course lessons (area `course`) are read from Learn, in course order, so they stay out of
	// the guides tree. Their own pages still open at /wiki/<slug>.
	const pages = (await listPages(env.DB)).filter((p) => p.area !== 'course');
	return { tree: buildTree(pages) };
};
