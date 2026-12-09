// Team training, the leaders' place in the Academy (DESIGN.md "Team training", docs/REFERENCE.md
// "Team training"): the AV sign-off board for people who may sign off (`rota.edit`) and assigned
// learning for people who may give it (`learning.assign`). Read only: a board move posts to the
// one board action on /admin/training and a gift to /admin/training/assigned, so there is no
// second write path. The view and the job are picked in the page (`viewParam`), never read here,
// so a switch costs no request (docs/PERFORMANCE.md "Academy and guides").
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { todayIso } from '#lib/server/db.js';
import { requireAnyCan } from '#lib/server/guards.js';
import { boardFor, catalogue } from '#lib/server/learning-assign.js';
import { trainingBoardData } from '#lib/server/training-board.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireAnyCan(locals, ['rota.edit', 'learning.assign'], url);
	depends('rota:data');
	const signs = can(locals.roles, 'rota.edit');
	const gives = can(locals.roles, 'learning.assign');
	const [board, assigned, things] = await Promise.all([
		signs ? trainingBoardData(env.DB) : null,
		gives ? boardFor(env.DB) : null,
		gives ? catalogue(env.DB) : null
	]);
	return { board, assigned, things, today: todayIso() };
};
