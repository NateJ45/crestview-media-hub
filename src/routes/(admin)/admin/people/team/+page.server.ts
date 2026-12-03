// Your team: a team lead (Creative, Youth social, Worship) sees the members of their own team
// and adds or removes MEMBERS of it, and nothing else (docs/TEAMS-PLAN.md answer 2). First
// names, the team and the level only: no email, no other team, no away dates, nothing about
// under-18s. Admins have the full Roles screen and are sent there. Every action re-checks
// `teams.lead` and then the team rule in team-admin.ts (own team, members only, youth only for
// the youth lead or an admin, youth hidden while the Youth account setting is off).
// The add picker never carries a Roster name: first name and last initial behind opaque keys,
// resolved here on the server (`personKey`), and people already on the team left out.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { listPeople, listTraining, servicesInRange, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import { addMember, removeMember } from '#lib/server/team-admin.js';
import { listTeamMembers } from '#lib/server/team-members.js';
import { leadPeoplePick, resolvePersonKey, teamsScreen } from '#lib/server/teams-screen.js';
import { derivedSince, leadTeamsOf } from '#lib/teams.js';
import type { Actions, PageServerLoad } from './$types';

const salt = () => env.BETTER_AUTH_SECRET ?? '';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'teams.lead', url);
	// Admins manage every team on the Roles screen.
	if (can(locals.roles, 'roles.manage')) redirect(303, '/admin/people/roles');
	depends('rota:data');
	const today = todayIso();
	const [people, training, services, stored, youthOn] = await Promise.all([
		listPeople(env.DB),
		listTraining(env.DB),
		servicesInRange(env.DB, derivedSince(today), '9999-12-31'),
		listTeamMembers(env.DB),
		youthAccountOn(env.DB)
	]);
	// Youth social is hidden while the setting is off, even from its own lead.
	const teams = leadTeamsOf(locals.roles).filter((t) => youthOn || t !== 'youth');
	const input = { people, training, services, stored, today, youthOn };
	return {
		teams,
		youthOn,
		teamRows: teamsScreen({
			...input,
			viewer: { mode: 'lead', teams, me: { rota: locals.rota, email: locals.user?.email ?? null } }
		}),
		teamPeople: await leadPeoplePick(input, teams, salt())
	};
};

const said = (r: { ok: boolean; status?: number; message: string }) =>
	r.ok
		? { ok: true as const, message: r.message }
		: fail((r.status as 400 | 403 | 404 | 409) ?? 400, { message: r.message });

export const actions: Actions = {
	teamAdd: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'teams.lead', url);
		const form = await request.formData();
		// A Roster person arrives as an opaque key, never a name; someone off the Roster by
		// the name and address the lead typed.
		const key = String(form.get('personKey') ?? '').trim();
		let person: string | null = null;
		if (key) {
			person = await resolvePersonKey(await listPeople(env.DB), salt(), key);
			if (!person) return fail(400, { message: 'Choose someone from the list.' });
		}
		return said(
			await addMember(
				env.DB,
				{ rota, roles: locals.roles, short: true },
				{
					person,
					name: form.get('name'),
					email: form.get('email'),
					team: form.get('team'),
					level: form.get('level')
				}
			)
		);
	},
	teamRemove: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'teams.lead', url);
		const id = (await request.formData()).get('id');
		return said(await removeMember(env.DB, { rota, roles: locals.roles, short: true }, id));
	}
};
