// Teams (/admin/content/teams, slice 8 of docs/TEAMS-AS-DATA-AUDIT.md): add, rename, retire and
// bring back a team, and switch the parts of the hub a team added here has. The load and every action check `teams.manage` themselves (layout guards do
// not cover form actions). Retiring keeps every row; the four built-in teams cannot be retired.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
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
import type { Actions, PageServerLoad } from './$types';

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

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'teams.manage', url);
	const teams = await readTeams(env.DB);
	return {
		back: { href: '/admin/content', label: 'Content' },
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
};

async function run(
	event: Parameters<Actions[string]>[0],
	act: (rota: string, form: FormData) => Promise<ManageResult>
) {
	const { locals, request, url } = event;
	const { rota } = requireCan(locals, 'teams.manage', url);
	const res = await act(rota, await request.formData());
	return res.ok ? { ok: true, key: res.key } : fail(400, { message: WORDS[res.reason] });
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const actions: Actions = {
	add: (e) =>
		run(e, (by, f) =>
			createTeam(env.DB, by, e.locals.roles, {
				key: text(f, 'key'),
				name: text(f, 'name'),
				workspaceName: text(f, 'workspaceName')
			})
		),
	// The team sheet, one Save for its name and its features: the features first (they can be refused), then the name. A blank name is
	// refused before either.
	rename: (e) =>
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
	retire: (e) => run(e, (by, f) => retireTeam(env.DB, by, e.locals.roles, text(f, 'key'))),
	bringBack: (e) => run(e, (by, f) => bringBackTeam(env.DB, by, e.locals.roles, text(f, 'key')))
};
