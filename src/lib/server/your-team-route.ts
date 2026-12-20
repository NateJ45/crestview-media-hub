// "Your team", the second part of Roles and teams (/admin/people/roles?view=team; it was
// /admin/people/team, which forwards here and still exports its own actions for a tab left open on the
// old build). A team lead (Creative, Youth social, Worship) sees the members of their own team and adds
// or removes MEMBERS of it, and nothing else (docs/TEAMS-PLAN.md answer 2). First names, the team and the
// level only: no email, no other team, no away dates, nothing about under-18s. Admins have the Roles part
// and no "Your team" (they used to be sent from the old page to Roles). Every action re-checks
// `teams.lead` and then the team rule in team-admin.ts (own team, members only, youth only for the youth
// lead or an admin, youth hidden while the Youth account setting is off).
// The add picker never carries a Roster name: first name and last initial behind opaque keys, resolved
// here on the server (`personKey`), and people already on the team left out.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { listPeople, listTraining, servicesInRange, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import { teamMemberActions } from '#lib/server/team-member-actions.js';
import { pickSalt } from '#lib/server/team-member-actions.js';
import { listTeamMembers } from '#lib/server/team-members.js';
import { leadPeoplePick, teamsScreen, type TeamPersonRow } from '#lib/server/teams-screen.js';
import { derivedSince, leadTeamsOf, type TeamId } from '#lib/teams.js';
import { EMAIL_SETTINGS } from '#lib/email-settings.js';
import { HOLD_ALL, holdKindsFor, isHoldKind } from '#lib/email-holds.js';
import { allHolds, holdPersonOf, holdsByRow, setHold } from '#lib/server/email-holds.js';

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
	const teams = leadTeamsOf(roles as Parameters<typeof leadTeamsOf>[0]).filter(
		(t) => youthOn || t !== 'youth'
	);
	return { teams, youthOn, input: { people, training, services, stored, today, youthOn } };
}

/** Whether this person has the part: a team lead who is not an admin (admins use Roles). */
export const hasYourTeam = (roles: Parameters<typeof can>[0]): boolean =>
	can(roles, 'teams.lead') && !can(roles, 'roles.manage');

/** The part's data, or null for anyone who may not have it (a lead of no team, a member, an admin). */
export async function yourTeamDesk(locals: App.Locals) {
	if (!hasYourTeam(locals.roles)) return null;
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
		teamPeople: await leadPeoplePick(input, teams, pickSalt())
	};
}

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

/**
 * A lead turns an email off (or on again) for someone on a team they lead. The person is a row of the
 * lead's own screen, found by its opaque key; a kind outside the lead's teams, or "everything" for
 * someone also on another team, is refused.
 */
export async function yourTeamEmailHold({ request, locals, url }: RequestEvent) {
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
}

/**
 * The part's actions on Roles and teams. `teamAdd` and `teamRemove` are the ones People posts too; the
 * email hold has its own name here because the Roles part already has an `emailHold`.
 */
export const yourTeamActions = { ...teamMemberActions, teamEmailHold: yourTeamEmailHold };

/** What /admin/people/team exported: a tab left open on it still posts under these names. */
export const oldTeamActions = { ...teamMemberActions, emailHold: yourTeamEmailHold };

/** What the Your team part's screen is drawn from. */
export type YourTeamData = NonNullable<Awaited<ReturnType<typeof yourTeamDesk>>>;
