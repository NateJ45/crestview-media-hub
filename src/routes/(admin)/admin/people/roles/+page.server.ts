// Roles: admins give someone an extra role (editor or church staff) or take it away again.
// Someone on the Roster is chosen from the list; someone off the rota (the pastors, other
// church staff) is added by name and email, which is what lets them sign in. The Sheet's
// roles (Setup C10 coordinators, ADMIN_EMAILS admins) show beside them but are changed in
// the Sheet and the secret, never here. Every action re-checks.
// Teams (docs/TEAMS-PLAN.md): the Teams section lists who is on which team (derived ones read
// only, with their source; stored ones with a level and Remove), adds a member, and "What this
// person sees" shows the frame a person gets. All team writes go through team-admin.ts.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { isGrantRole } from '#lib/server/access.js';
import {
	addLeader,
	leaderChoices,
	leadersText,
	listLeaders,
	readAvAccess,
	removeLeader
} from '#lib/server/av-access.js';
import { isGivableGrant } from '#lib/capabilities.js';
import { getMeta, listPeople, listTraining, servicesInRange, todayIso } from '#lib/server/db.js';
import { grantRole, listGrants, revokeGrant } from '#lib/server/role-grants.js';
import { requireCan } from '#lib/server/guards.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import {
	addPerson,
	ROLE_SAID,
	YOUTH_OFF_WORDS,
	rolesScreen,
	signInTimes
} from '#lib/server/roles-screen.js';
import { addMember, removeMember, setLevel } from '#lib/server/team-admin.js';
import { listTeamMembers } from '#lib/server/team-members.js';
import {
	addablePeople,
	previewByEmail,
	teamsScreen,
	type PreviewResult
} from '#lib/server/teams-screen.js';
import { derivedSince } from '#lib/teams.js';
import type { Actions, PageServerLoad } from './$types';

const norm = (s: string) => s.trim().toLowerCase();

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'roles.manage', url);
	depends('rota:data');
	const today = todayIso();
	const [people, meta, grants, signIns, youthOn, training, services, stored, leaders, avAccess] =
		await Promise.all([
			listPeople(env.DB),
			getMeta(env.DB),
			listGrants(env.DB),
			signInTimes(env.DB),
			youthAccountOn(env.DB),
			listTraining(env.DB),
			servicesInRange(env.DB, derivedSince(today), '9999-12-31'),
			listTeamMembers(env.DB),
			listLeaders(env.DB),
			readAvAccess(env.DB)
		]);
	// AV rota step A4: once the hub is the master for sign-in, the leaders are the hub's list.
	const hubOn = !!avAccess?.hubOn;
	const screen = rolesScreen(
		people,
		hubOn ? leadersText(leaders) : meta?.setup?.coordinators,
		env.ADMIN_EMAILS,
		grants,
		signIns,
		youthOn
	);
	return {
		...screen,
		teamRows: teamsScreen({
			people,
			training,
			services,
			stored,
			today,
			youthOn,
			viewer: { mode: 'admin' }
		}),
		teamPeople: addablePeople(people),
		previewPeople: previewOptions(people, screen, stored),
		avLeaders: {
			hubOn,
			leaders,
			choices: hubOn ? await leaderChoices(env.DB) : [],
			check: avAccess
				? { checkedAt: avAccess.checkedAt, checked: avAccess.checked, differ: avAccess.differ }
				: null
		}
	};
};

/** Who "What this person sees" can show: anyone who can sign in, by Roster name or email. */
function previewOptions(
	people: Awaited<ReturnType<typeof listPeople>>,
	screen: ReturnType<typeof rolesScreen>,
	stored: Awaited<ReturnType<typeof listTeamMembers>>
) {
	const onRoster = people
		.filter((p) => p.email.trim())
		.map((p) => ({ value: `rota:${norm(p.rota)}`, label: p.rota }));
	const offRoster = new Map<string, string>();
	for (const g of screen.grants) {
		if (!g.revokedAt && g.offRota && g.email) offRoster.set(g.email, g.name ?? g.email);
	}
	const rosterEmails = new Set(people.map((p) => norm(p.email)));
	for (const m of stored) {
		if (m.kind === 'email' && !rosterEmails.has(m.subject)) {
			offRoster.set(m.subject, m.name ?? m.subject);
		}
	}
	return [
		...onRoster.sort((a, b) => a.label.localeCompare(b.label)),
		...[...offRoster].map(([email, name]) => ({ value: `email:${norm(email)}`, label: name }))
	];
}

const said = (r: { ok: boolean; status?: number; message: string }) =>
	r.ok
		? { ok: true as const, teams: true as const, message: r.message }
		: fail((r.status as 400 | 403 | 404 | 409) ?? 400, {
				teams: true as const,
				message: r.message
			});

const LEADER_REFUSED = {
	off: 'AV leaders change in the Setup tab of the Sheet until the AV rota moves to the hub.',
	'not-roster': 'Choose someone from the Roster.',
	exists: 'They are already an AV leader.',
	missing: 'They are not on the list any more.'
} as const;

export const actions: Actions = {
	// AV leaders (Setup C10 in the hub, av-access.ts): admins only, and only once the hub is the
	// master. Audited by row id.
	leaderAdd: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const name = String((await request.formData()).get('person') ?? '').trim();
		if (!name) return fail(400, { leaders: true, message: 'Choose someone.' });
		const r = await addLeader(env.DB, name, rota);
		return r.ok
			? { ok: true, leaders: true, message: `${name} is now an AV leader.` }
			: fail(r.reason === 'exists' ? 409 : 400, {
					leaders: true,
					message: LEADER_REFUSED[r.reason]
				});
	},
	leaderRemove: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id < 1) return fail(400, { leaders: true, message: 'Try again.' });
		const r = await removeLeader(env.DB, id, rota);
		return r.ok
			? { ok: true, leaders: true, message: 'Taken off the AV leaders.' }
			: fail(400, { leaders: true, message: LEADER_REFUSED[r.reason] });
	},
	grant: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const form = await request.formData();
		const person = String(form.get('person') ?? '').trim();
		const role = form.get('role');
		// Only Editor and Church staff are given here; the team roles go through Teams (teamAdd).
		if (!isGrantRole(role) || !isGivableGrant(role))
			return fail(400, { message: 'Choose a role.' });
		// Anyone on the list: On rota, or named as a coordinator or admin, whatever their status.
		const [people, meta] = await Promise.all([listPeople(env.DB), getMeta(env.DB)]);
		const screen = rolesScreen(people, meta?.setup?.coordinators, env.ADMIN_EMAILS, []);
		const match = screen.people.find((p) => p.rota.toLowerCase() === person.toLowerCase());
		if (!match) return fail(400, { message: 'Choose someone from the list.' });
		const r = await grantRole(env.DB, { subject: match.rota, kind: 'rota', role }, rota);
		if (!r.ok && r.reason === 'youth-off') return fail(400, { message: YOUTH_OFF_WORDS });
		if (!r.ok) {
			return fail(r.reason === 'exists' ? 409 : 400, {
				message:
					r.reason === 'exists'
						? `${match.rota} already has that role.`
						: 'That did not work. Try again.'
			});
		}
		return {
			ok: true,
			message: `${match.rota} is now ${ROLE_SAID[role]}.`
		};
	},
	add: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const form = await request.formData();
		if (!isGivableGrant(form.get('role')))
			return fail(400, { add: true, message: 'Choose a role.' });
		const r = await addPerson(
			env.DB,
			{ name: form.get('name'), email: form.get('email'), role: form.get('role') },
			rota
		);
		return r.ok
			? { ok: true, add: true, message: r.message }
			: fail(r.status, { add: true, message: r.message });
	},
	revoke: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0) return fail(400, { message: 'No role given.' });
		const ok = await revokeGrant(env.DB, id, rota);
		return ok
			? { ok: true, message: 'Role taken away. It stays in the history below.' }
			: fail(404, { message: 'That role has already been taken away. Reload the page.' });
	},

	// ---- Teams ----
	// Each re-checks `roles.manage` here and the team rule again inside team-admin.ts.
	teamAdd: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const form = await request.formData();
		const r = await addMember(
			env.DB,
			{ rota, roles: locals.roles },
			{
				person: form.get('person'),
				name: form.get('name'),
				email: form.get('email'),
				team: form.get('team'),
				level: form.get('level')
			}
		);
		return said(r);
	},
	teamRemove: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const id = (await request.formData()).get('id');
		return said(await removeMember(env.DB, { rota, roles: locals.roles }, id));
	},
	teamLevel: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'roles.manage', url);
		const form = await request.formData();
		return said(
			await setLevel(env.DB, { rota, roles: locals.roles }, form.get('id'), form.get('level'))
		);
	},
	// Read only: nothing is written or sent. The person comes from the list the page built.
	preview: async ({ request, locals, url }) => {
		requireCan(locals, 'roles.manage', url);
		const who = String((await request.formData()).get('who') ?? '');
		const [people, meta, grants, stored] = await Promise.all([
			listPeople(env.DB),
			getMeta(env.DB),
			listGrants(env.DB),
			listTeamMembers(env.DB)
		]);
		const screen = rolesScreen(people, meta?.setup?.coordinators, env.ADMIN_EMAILS, grants);
		// The picker's value, or a row's Preview button: `rota:<name>` for anyone on the Roster,
		// `email:<address>` for someone off it who has a role or a team. Case does not matter.
		const option = previewOptions(people, screen, stored).find((o) => norm(o.value) === norm(who));
		const roster = who.startsWith('rota:')
			? people.find((x) => norm(x.rota) === norm(who.slice(5)))
			: undefined;
		if (!option && !roster)
			return fail(400, {
				view: true as const,
				preview: null,
				message: 'Choose someone from the list.'
			});
		const label = option?.label ?? roster?.rota ?? '';
		const result: PreviewResult = roster
			? await previewByEmail(env.DB, roster.rota, roster.email, env.ADMIN_EMAILS)
			: await previewByEmail(env.DB, label, who.slice(6), env.ADMIN_EMAILS);
		return { view: true as const, preview: result };
	}
};
