// Teams (/admin/content/teams, slice 8 of docs/TEAMS-AS-DATA-AUDIT.md): add, rename, retire and
// bring back a team. The load and every action check `teams.manage` themselves (layout guards do
// not cover form actions). Retiring keeps every row; the four built-in teams cannot be retired.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { readTeams } from '#lib/server/teams-db.js';
import {
	bringBackTeam,
	createTeam,
	renameTeam,
	retireTeam,
	type ManageResult
} from '#lib/server/teams-manage.js';
import { TEAM_IDS } from '#lib/teams.js';
import type { Actions, PageServerLoad } from './$types';

const WORDS: Record<Exclude<ManageResult, { ok: true }>['reason'], string> = {
	forbidden: 'You cannot change teams.',
	'bad-key': 'The short name needs lower-case letters, digits or hyphens, starting with a letter.',
	'bad-name': 'Give the team a name.',
	exists: 'There is already a team with that short name.',
	unknown: 'That team is not in the list.',
	'built-in': 'The four first teams cannot be retired.'
};

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'teams.manage', url);
	const teams = await readTeams(env.DB);
	return {
		back: { href: '/admin/content', label: 'Content' },
		teams: teams.map((t) => ({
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
	rename: (e) =>
		run(e, (by, f) =>
			renameTeam(env.DB, by, e.locals.roles, text(f, 'key'), {
				name: text(f, 'name'),
				workspaceName: text(f, 'workspaceName')
			})
		),
	retire: (e) => run(e, (by, f) => retireTeam(env.DB, by, e.locals.roles, text(f, 'key'))),
	bringBack: (e) => run(e, (by, f) => bringBackTeam(env.DB, by, e.locals.roles, text(f, 'key')))
};
