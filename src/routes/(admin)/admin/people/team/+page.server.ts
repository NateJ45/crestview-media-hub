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
import {
	leadPeoplePick,
	resolvePersonKey,
	teamsScreen,
	type TeamPersonRow
} from '#lib/server/teams-screen.js';
import { derivedSince, leadTeamsOf, type TeamId } from '#lib/teams.js';
import { EMAIL_SETTINGS } from '#lib/email-settings.js';
import { HOLD_ALL, holdKindsFor, isHoldKind } from '#lib/email-holds.js';
import { allHolds, holdPersonOf, holdsByRow, setHold } from '#lib/server/email-holds.js';
import type { Actions, PageServerLoad } from './$types';

const salt = () => env.BETTER_AUTH_SECRET ?? '';

/** What the screen is built from, read together (the load and the email action). */
async function readTeam(roles: readonly string[]) {
	const today = todayIso();
	const [people, training, services, stored, youthOn] = await Promise.all([
		listPeople(env.DB),
		listTraining(env.DB),
		servicesInRange(env.DB, derivedSince(today), '9999-12-31'),
		listTeamMembers(env.DB),
		youthAccountOn(env.DB)
	]);
	// Youth social is hidden while the setting is off, even from its own lead.
	const teams = leadTeamsOf(roles).filter((t) => youthOn || t !== 'youth');
	return { teams, youthOn, input: { people, training, services, stored, today, youthOn } };
}

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'teams.lead', url);
	// Admins manage every team on the Roles screen.
	if (can(locals.roles, 'roles.manage')) redirect(303, '/admin/people/roles');
	depends('rota:data');
	const [{ teams, youthOn, input }, holds] = await Promise.all([
		readTeam(locals.roles),
		allHolds(env.DB)
	]);
	// The real key behind each row stays here: a lead's rows carry opaque keys only.
	const refs = new Map<string, string>();
	const teamRows = teamsScreen({
		...input,
		refs,
		viewer: { mode: 'lead', teams, me: { rota: locals.rota, email: locals.user?.email ?? null } }
	});
	const everyone = teamsScreen({ ...input, viewer: { mode: 'admin' } });
	return {
		teams,
		youthOn,
		teamRows,
		holds: holdsByRow(teamRows, holds, refs),
		holdKinds: holdKindsFor(teams, false),
		// "Automatic emails" (every kind) only for someone on no team this lead does not lead.
		allowAll: Object.fromEntries(
			teamRows.map((r) => [r.key, onlyMine(everyone, refs.get(r.key), teams)])
		),
		teamPeople: await leadPeoplePick(input, teams, salt())
	};
};

/** Whether every team this person is on is one the lead leads (admin view of the same row). */
function onlyMine(
	everyone: readonly TeamPersonRow[],
	realKey: string | undefined,
	teams: readonly TeamId[]
): boolean {
	if (!realKey) return false;
	const row = everyone.find((r) => r.key === realKey);
	return !!row && row.teams.every((c) => teams.includes(c.team));
}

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
	// A lead turns an email off (or on again) for someone on a team they lead. The person is a row
	// of the lead's own screen, found by its opaque key; a kind outside the lead's teams, or
	// "everything" for someone also on another team, is refused.
	emailHold: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'teams.lead', url);
		const form = await request.formData();
		const kind = form.get('kind');
		if (!isHoldKind(kind)) return fail(400, { message: 'Choose an email.' });
		const { teams, input } = await readTeam(locals.roles);
		const refs = new Map<string, string>();
		const rows = teamsScreen({
			...input,
			refs,
			viewer: { mode: 'lead', teams, me: { rota: locals.rota, email: locals.user?.email ?? null } }
		});
		const key = String(form.get('who') ?? '');
		// A lead's keys are positions on the screen, so the name shown must match too: a list that
		// changed since the page loaded never holds the wrong person's email.
		const row = rows.find((r) => r.key === key && r.name === String(form.get('name') ?? ''));
		const real = row ? refs.get(row.key) : undefined;
		const person = real ? holdPersonOf(real) : null;
		if (!row || !person)
			return fail(400, { message: 'They are not on your team any more. Reload the page.' });
		const allowed =
			kind === HOLD_ALL
				? onlyMine(teamsScreen({ ...input, viewer: { mode: 'admin' } }), real, teams)
				: holdKindsFor(teams, false).includes(kind);
		if (!allowed) return fail(403, { message: 'Only an admin can change that email for them.' });
		const hold = form.get('hold') === 'on';
		await setHold(env.DB, person, kind, hold, rota);
		const what = kind === HOLD_ALL ? 'automatic emails' : EMAIL_SETTINGS[kind].stop;
		return {
			ok: true as const,
			message: hold ? `${row.name} will not get ${what}.` : `${row.name} gets ${what} again.`
		};
	},
	teamRemove: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'teams.lead', url);
		const id = (await request.formData()).get('id');
		return said(await removeMember(env.DB, { rota, roles: locals.roles, short: true }, id));
	}
};
