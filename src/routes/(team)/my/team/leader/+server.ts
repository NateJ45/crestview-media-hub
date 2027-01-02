// The leaders' part of a person's panel in the team directory (/my/team/people?who=): GET only, read
// only, fetched by the panel when a leader opens someone, so the directory's load never reads
// `?who=` and a volunteer's page carries none of it. Two parts, each for its own readers:
//   glance  `rota.read` (the People page's own capability): `leaderGlance` (people-glance.ts)
//   edit    what this leader may change here, and only that: `personEdit` (person-edit.ts)
// A leader of Creative or of a team added in the hub gets `edit` alone, with their own team's jobs,
// about their own people; any other name is "not found", like one nobody has.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { leaderGlance } from '#lib/server/people-glance.js';
import { maySeePanel, personEdit } from '#lib/server/person-edit.js';
import { accessRowOf } from '#lib/server/roles-route.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!maySeePanel(locals.roles)) requireCan(locals, 'rota.read', url);
	const who = (url.searchParams.get('who') ?? '').trim();
	if (!who || who.length > 80) error(404, 'Nobody on the Roster has that name.');
	const today = todayIso();
	const [glance, edit] = await Promise.all([
		can(locals.roles, 'rota.read')
			? leaderGlance(env.DB, who, today, { minors: can(locals.roles, 'minors.read') })
			: null,
		personEdit(env.DB, who, locals.roles, today, (p) => accessRowOf(locals, p.rota))
	]);
	if (!edit) error(404, 'Nobody on the Roster has that name.');
	return json(
		{ glance, signOff: can(locals.roles, 'rota.edit'), edit },
		{ headers: { 'cache-control': 'private, no-store' } }
	);
};
