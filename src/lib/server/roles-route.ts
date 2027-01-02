// Roles and access, the "Roles" part of Roles and teams (/admin/people/roles; rethought 2026-12-10): one row
// per person, each place they hold changed on that row. `set` is the one write (access-set.ts calls the
// existing writers: the AV leaders list, team rows, grants). `add` puts someone off the rota on with a
// first place, and `preview` shows what a person sees. Every action re-checks `roles.manage`; the person is
// always looked up in the list this file builds, never taken from the form as written.
// ADMIN_EMAILS stays a secret: shown, never changed here.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { cleanEmail } from '#lib/server/access.js';
import { listLeaders, leadersText } from '#lib/server/av-access.js';
import { isGivableGrant } from '#lib/capabilities.js';
import { listPeople, listTraining, servicesInRange, todayIso } from '#lib/server/db.js';
import { listGrants } from '#lib/server/role-grants.js';
import { requireCan } from '#lib/server/guards.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import { addPerson, rolesScreen, signInTimes } from '#lib/server/roles-screen.js';
import { addMember } from '#lib/server/team-admin.js';
import { listTeamMembers } from '#lib/server/team-members.js';
import { previewByEmail, teamsScreen, type PreviewResult } from '#lib/server/teams-screen.js';
import { hasYourTeam } from '#lib/server/your-team-route.js';
import { accessScreen } from '#lib/server/access-screen.js';
import { isSetField, resolveRow, setAccess } from '#lib/server/access-set.js';
import { derivedSince, isTeamId, isTeamLevel } from '#lib/teams.js';
import { EMAIL_SETTINGS } from '#lib/email-settings.js';
import { HOLD_ALL, holdKindsFor, isHoldKind } from '#lib/email-holds.js';
import { allHolds, holdPersonOf, holdsByRow, setHold } from '#lib/server/email-holds.js';
import type { RequestEvent } from '@sveltejs/kit';

/** Which parts of Roles and teams a person may open: one capability each, as on the old pages. */
export const rolesParts = (roles: Parameters<typeof can>[0]) => ({
	roles: can(roles, 'roles.manage'),
	team: hasYourTeam(roles),
	teams: can(roles, 'teams.manage')
});

/** The parts' views, in the order they are offered; the first one a person has is their default. */
export const ROLES_VIEWS = ['roles', 'team', 'teams'] as const;
export type RolesView = (typeof ROLES_VIEWS)[number];

const norm = (s: string) => s.trim().toLowerCase();

/** Everything the screen is built from, read together. */
async function readAll() {
	const today = todayIso();
	const [people, grants, signIns, youthOn, training, services, stored, leaders] = await Promise.all(
		[
			listPeople(env.DB),
			listGrants(env.DB),
			signInTimes(env.DB),
			youthAccountOn(env.DB),
			listTraining(env.DB),
			servicesInRange(env.DB, derivedSince(today), '9999-12-31'),
			listTeamMembers(env.DB),
			listLeaders(env.DB)
		]
	);
	const teamRows = teamsScreen({
		people,
		training,
		services,
		stored,
		today,
		youthOn,
		viewer: { mode: 'admin' }
	});
	const rows = accessScreen({
		people,
		leaders,
		adminEmailsText: env.ADMIN_EMAILS,
		grants,
		teamRows,
		signIns
	});
	return { people, grants, signIns, youthOn, leaders, rows };
}

/**
 * The Roles part's data (`roles.manage` only; null for anyone else, so nothing of it reaches their page).
 * The fields keep the shapes the old page returned.
 */
export async function rolesDesk(locals: App.Locals) {
	if (!can(locals.roles, 'roles.manage')) return null;
	const [{ people, grants, signIns, youthOn, leaders, rows }, holds] = await Promise.all([
		readAll(),
		allHolds(env.DB)
	]);
	// The notices (a leader with no Roster row or no email) and the history of roles taken away.
	const screen = rolesScreen(
		people,
		leadersText(leaders),
		env.ADMIN_EMAILS,
		grants,
		signIns,
		youthOn
	);
	return {
		rows,
		holds: holdsByRow(rows, holds),
		holdKinds: holdKindsFor([], true),
		youthOn,
		problems: screen.problems,
		ended: screen.grants.filter((g) => g.revokedAt)
	};
}

/**
 * One Roster person's row on the same list, for the teams part of their panel on People
 * (person-edit.ts). `roles.manage` only: null for anyone else, and for someone not on the list.
 */
export async function accessRowOf(locals: App.Locals, rotaName: string) {
	if (!can(locals.roles, 'roles.manage')) return null;
	const { rows, youthOn } = await readAll();
	const row = rows.find((r) => r.key === `rota:${norm(rotaName)}`);
	return row ? { row, youthOn } : null;
}

/** The Roles part's actions, under the names the page has always had. Each checks `roles.manage` itself. */
export const rolesActions = {
	set: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const form = await request.formData();
		const field = form.get('field');
		if (!isSetField(field)) return fail(400, { message: 'Choose what to change.' });
		const { rows, youthOn } = await readAll();
		const row = resolveRow(rows, form.get('who'), form.get('name'));
		if (!row) return fail(400, { message: 'They are not on the list any more. Reload the page.' });
		const r = await setAccess(
			env.DB,
			{ rota, roles: locals.roles },
			row,
			field,
			form.get('value'),
			youthOn
		);
		return r.ok ? { ok: true, message: r.message } : fail(r.status, { message: r.message });
	},

	// Someone off the rota: a name, an address and their first place (a team or an extra role).
	add: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const form = await request.formData();
		const [kind, level] = String(form.get('give') ?? '').split(':');
		if (isGivableGrant(kind) && !level) {
			const r = await addPerson(
				env.DB,
				{ name: form.get('name'), email: form.get('email'), role: kind },
				rota
			);
			return r.ok
				? { ok: true, add: true, message: r.message }
				: fail(r.status, { add: true, message: r.message });
		}
		if (isTeamId(kind) && kind !== 'av' && isTeamLevel(level)) {
			if (!cleanEmail(form.get('email')))
				return fail(400, { add: true, message: 'That email address does not look right.' });
			const r = await addMember(
				env.DB,
				{ rota, roles: locals.roles },
				{ name: form.get('name'), email: form.get('email'), team: kind, level }
			);
			return r.ok
				? { ok: true, add: true, message: r.message }
				: fail(r.status, { add: true, message: r.message });
		}
		return fail(400, { add: true, message: 'Choose what to give them.' });
	},

	// A leader's email hold for one person (email-holds.ts): `kind` is a setting or "all", `hold`
	// "on" turns that email off for them. The person is a row of the list.
	emailHold: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const form = await request.formData();
		const kind = form.get('kind');
		if (!isHoldKind(kind)) return fail(400, { message: 'Choose an email.' });
		const { rows } = await readAll();
		const row = rows.find((r) => r.key === norm(String(form.get('who') ?? '')));
		const person = row ? holdPersonOf(row.key) : null;
		if (!row || !person)
			return fail(400, { message: 'They are not on the list any more. Reload the page.' });
		const hold = form.get('hold') === 'on';
		await setHold(env.DB, person, kind, hold, rota);
		const first = row.name.trim().split(/\s+/)[0] || row.name;
		const what = kind === HOLD_ALL ? 'automatic emails' : EMAIL_SETTINGS[kind].stop;
		return {
			ok: true,
			message: hold ? `${first} will not get ${what}.` : `${first} gets ${what} again.`
		};
	},

	// Read only: nothing is written or sent. The person is a row of the list.
	preview: async ({ request, locals, url }: RequestEvent) => {
		requireCan(locals, 'roles.manage', url);
		const who = String((await request.formData()).get('who') ?? '');
		const { rows, people } = await readAll();
		const row = rows.find((r) => r.key === norm(who));
		if (!row) return fail(400, { view: true as const, preview: null, message: 'Reload the page.' });
		const email = row.onRoster
			? (people.find((p) => norm(p.rota) === norm(row.name))?.email ?? '')
			: row.email;
		const result: PreviewResult = await previewByEmail(env.DB, row.name, email, env.ADMIN_EMAILS);
		return { view: true as const, preview: result };
	}
};

/** What the Roles part's screen is drawn from. */
export type RolesDeskData = NonNullable<Awaited<ReturnType<typeof rolesDesk>>>;
