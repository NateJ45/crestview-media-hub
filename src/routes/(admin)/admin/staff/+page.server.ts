// Church overview: what the pastors see when they sign in. Read only (no actions), no
// contact details, counts only for enquiries. Coordinators and admins may open it too.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { countClipsWaiting } from '#lib/server/social-clips.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { staffData } from '#lib/server/staff-data.js';
import { listDecisions, teamHealth } from '#lib/server/rota-health.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'staff.overview', url);
	depends('rota:data');
	const today = todayIso();
	// Rota health without names: team numbers, the recruiting goal and where decisions stand.
	const [overview, health, decisions, clipsWaiting] = await Promise.all([
		staffData(env.DB, today),
		teamHealth(env.DB, today),
		listDecisions(env.DB),
		// Sermon clips waiting for the preacher's OK: a count and a way in, for who may give it.
		can(locals.roles, 'clips.approve') ? countClipsWaiting(env.DB) : 0
	]);
	return {
		clipsWaiting,
		// The list lives under Content (content.list): church staff without it get the count as
		// information, never a link that sends them back here (flow audit 2026-12-11, Admin 3).
		clipsHref:
			can(locals.roles, 'clips.approve') && can(locals.roles, 'content.list')
				? '/admin/content/social/clips'
				: null,
		overview,
		health,
		decisions: decisions.map((d) => ({ id: d.id, title: d.title, by: d.by, status: d.status }))
	};
};
