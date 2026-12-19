// The team directory (/my/team, capability team.directory): who everyone is and what they do.
// Signed-in team members only, the worship team included (2026-12-09); church staff do not have it. Contact
// details are in the data only where the person switched them on (loadDirectory), never away
// dates. The Church staff list (staff.edit, published only) sits under the team. Coordinators
// (profiles.moderate) may hide or show again a picture or words. A team's leader also gets that
// team's own controls (people-teams.ts): add someone, take someone off, and its one choice.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import { managedTeams, peopleTeams, shownAddedTeams } from '#lib/server/people-teams.js';
import { pickSalt, teamMemberActions } from '#lib/server/team-member-actions.js';
import { setEachService } from '#lib/server/teams-manage.js';
import { readStaff } from '#lib/server/church-staff.js';
import { personKey } from '#lib/server/person-key.js';
import { getProfile, isEmptyProfile, loadDirectory, setHidden } from '#lib/server/profiles.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'team.directory', url);
	depends('rota:data');
	const me = personKey(locals);
	// The Youth account is a hub setting; only whoever may change a team's members needs it.
	const youthOn = can(locals.roles, 'teams.lead') && (await youthAccountOn(env.DB));
	const [people, teams, mine, staff] = await Promise.all([
		loadDirectory(env.DB, {
			person: me,
			moderate: can(locals.roles, 'profiles.moderate'),
			added: shownAddedTeams(locals.roles),
			manages: managedTeams(locals.roles, youthOn)
		}),
		peopleTeams(env.DB, locals.roles, { salt: pickSalt(), youthOn }),
		getProfile(env.DB, me),
		// The published Church staff list only, never the working copy.
		readStaff(env.DB)
	]);
	return {
		people,
		teams,
		staff,
		mineEmpty: isEmptyProfile(mine),
		// Coordinators already see contact details on the person's page in the coordinator area.
		peopleLink: can(locals.roles, 'rota.read'),
		moderate: can(locals.roles, 'profiles.moderate')
	};
};

export const actions: Actions = {
	// "Add someone" and "Take off": the same two writes as a lead's "Your team" page.
	...teamMemberActions,
	// "Different people at each service", by whoever may change that team's jobs.
	eachService: async ({ locals, url, request }) => {
		const f = await request.formData();
		const team = String(f.get('team') ?? '');
		requireCan(locals, 'jobs.manage', url, team);
		const on = f.get('on') === 'yes';
		const r = await setEachService(env.DB, personKey(locals), locals.roles, team, on);
		if (!r.ok)
			return fail(r.reason === 'forbidden' ? 403 : 409, {
				message: 'That team cannot be changed here. Reload the page.'
			});
		return {
			message: on
				? 'Each service has its own people from now on.'
				: 'The same people do the whole day from now on.'
		};
	},
	hide: async ({ locals, url, request }) => {
		requireCan(locals, 'profiles.moderate', url);
		const f = await request.formData();
		// Whose picture or words: a moderation target, never "the person being edited".
		const person = String(f.get('person') ?? '');
		const what = f.get('what');
		if (what !== 'picture' && what !== 'text')
			return fail(400, { message: 'Pick the picture or the words.' });
		const hidden = f.get('hidden') === 'yes';
		const ok = await setHidden(env.DB, personKey(locals), person, what, hidden);
		if (!ok) return fail(404, { message: 'There is nothing from them to hide.' });
		const thing = what === 'picture' ? 'picture is' : 'words are';
		return { message: `${person}'s ${thing} ${hidden ? 'hidden' : 'showing again'}.` };
	}
};
