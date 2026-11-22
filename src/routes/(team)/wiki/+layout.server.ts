// The guides: every live guide as a tree (no bodies), for the sidebar and the home page.
// The (team) layout above has already checked the person is on the team.
import { env } from 'cloudflare:workers';
import { buildTree, listPages } from '#lib/server/wiki.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async () => {
	const pages = await listPages(env.DB);
	return { tree: buildTree(pages) };
};
