// "Teams", the third part of Roles and teams (/admin/people/roles?view=teams; it was
// /admin/content/teams, which forwards here and still exports its own actions for a tab left open on the
// old build; slice 8 of docs/TEAMS-AS-DATA-AUDIT.md): add, rename, retire and bring back a team, and
// switch the parts of the hub a team added here has. The data and every action check `teams.manage`
// themselves (layout guards do not cover form actions). Retiring keeps every row; the four built-in teams
// cannot be retired.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { readTeams } from '#lib/server/teams-db.js';
import {
	bringBackTeam,
	createTeam,
	maySwitch,
	renameTeam,
	retireTeam,
	switchFeatures,
	type ManageResult
} from '#lib/server/teams-manage.js';
import { TEAM_IDS } from '#lib/teams.js';
import { featuresOf } from '#lib/team-features.js';
import { TEAM_SWITCHES, partsOf } from '#lib/team-feature-words.js';

const WORDS: Record<Exclude<ManageResult, { ok: true }>['reason'], string> = {
	forbidden: 'You cannot change teams.',
	'bad-key': 'The short name needs lower-case letters, digits or hyphens, starting with a letter.',
	'bad-name': 'Give the team a name.',
	exists: 'There is already a team with that short name.',
	unknown: 'That team is not in the list.',
	'built-in': 'The four first teams cannot be retired or changed here.',
	retired: 'Bring the team back first.',
	locked: 'That part cannot be switched here.',
	'not-yours': 'You can only switch parts you have yourself. Ask an admin.'
};

/** The part's data (`teams.manage`), or null for anyone else. */
export async function manageTeamsDesk(locals: App.Locals) {
	if (!can(locals.roles, 'teams.manage')) return null;
	const teams = await readTeams(env.DB);
	return {
		/** What may be switched for a team added here; `may` is false for a part only an admin gives. */
		switches: TEAM_SWITCHES.map((s) => ({ ...s, may: maySwitch(locals.roles, s.feature) })),
		teams: teams.map((t) => ({
			features: featuresOf(t.key).filter((f) => TEAM_SWITCHES.some((s) => s.feature === f)),
			parts: partsOf(t.key),
			key: t.key,
			name: t.name,
			workspaceName: t.workspaceName,
			retired: t.retiredAt !== null,
			builtIn: (TEAM_IDS as readonly string[]).includes(t.key)
		}))
	};
}

async function run(
	event: RequestEvent,
	act: (rota: string, form: FormData) => Promise<ManageResult>
) {
	const { locals, request, url } = event;
	const { rota } = requireCan(locals, 'teams.manage', url);
	const res = await act(rota, await request.formData());
	return res.ok ? { ok: true, key: res.key } : fail(400, { message: WORDS[res.reason] });
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

/** The four writes, each checking `teams.manage` first. */
export const manageTeamsActions = {
	add: (e: RequestEvent) =>
		run(e, (by, f) =>
			createTeam(env.DB, by, e.locals.roles, {
				key: text(f, 'key'),
				name: text(f, 'name'),
				workspaceName: text(f, 'workspaceName')
			})
		),
	// The team sheet, one Save for its name and its features: the features first (they can be refused), then the name. A blank name is
	// refused before either.
	rename: (e: RequestEvent) =>
		run(e, async (by, f) => {
			const key = text(f, 'key');
			if (!text(f, 'name').trim()) return { ok: false, reason: 'bad-name' };
			if (!(TEAM_IDS as readonly string[]).includes(key)) {
				const res = await switchFeatures(
					env.DB,
					by,
					e.locals.roles,
					key,
					f.getAll('was').map(String),
					[...f.keys()].flatMap((k) => /^on_(.+)$/.exec(k)?.[1] ?? [])
				);
				if (!res.ok) return res;
			}
			// Only the features moved: no rename is written down.
			if (text(f, 'name').trim() === text(f, 'was_name')) return { ok: true, key };
			return renameTeam(env.DB, by, e.locals.roles, key, {
				name: text(f, 'name'),
				workspaceName: text(f, 'workspaceName')
			});
		}),
	retire: (e: RequestEvent) =>
		run(e, (by, f) => retireTeam(env.DB, by, e.locals.roles, text(f, 'key'))),
	bringBack: (e: RequestEvent) =>
		run(e, (by, f) => bringBackTeam(env.DB, by, e.locals.roles, text(f, 'key')))
};

/** The same writes under the names Roles and teams uses (its Roles part already has an `add`). */
export const manageTeamsNamedActions = {
	manageTeamAdd: manageTeamsActions.add,
	manageTeamRename: manageTeamsActions.rename,
	manageTeamRetire: manageTeamsActions.retire,
	manageTeamBringBack: manageTeamsActions.bringBack
};

/** What the Teams part's screen is drawn from. */
export type ManageTeamsData = NonNullable<Awaited<ReturnType<typeof manageTeamsDesk>>>;
