// The team directory (/my/team, capability team.directory): who everyone is and what they do.
// Signed-in team members only, the worship team included (2026-12-09); church staff do not have it. Contact
// details are in the data only where the person switched them on (loadDirectory), never away
// dates. The Church staff list (staff.edit, published only) sits under the team. Coordinators
// (profiles.moderate) may hide or show again a picture or words. A team's leader also gets that
// team's own controls (people-teams.ts): add someone, take someone off, and its one choice.
// Leaders' views (step 11, docs/REFERENCE.md "Profiles and team directory"): what /admin/people (the
// AV Roster) and /admin/creative/people (the Creative rota) did is here too, in place, beside a team's
// card. `roster` (rota.read) and `creative` (a lead of Creative, an admin or the pastor, to read) are
// left out of the data for anyone without the capability, are streamed so the directory never waits for
// them, and every action checks its own capability again. The pastor may lack team.directory: then the
// page holds only those views and nothing of the directory (`directory` false, the lists empty).
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can, mayView } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { creativeDesk, creativePageActions } from '#lib/server/creative-people-route.js';
import { rosterDesk, rosterPageActions } from '#lib/server/roster-route.js';
import { signupPrefill } from '#lib/server/enquiry-board.js';
import { marksTeams } from '#lib/server/person-edit.js';
import { streamed } from '#lib/server/stream.js';
import { bandOn } from '#lib/server/band-rota.js';
import { bandPeopleDesk, bandPeopleNewActions } from '#lib/server/band-people-route.js';
import { choirDesk, choirNewActions } from '#lib/server/choir-route.js';
import { getHubSettings, youthAccountOn } from '#lib/server/hub-settings.js';
import { managedTeams, peopleTeams, shownAddedTeams } from '#lib/server/people-teams.js';
import { pickSalt, teamMemberActions } from '#lib/server/team-member-actions.js';
import { setEachService } from '#lib/server/teams-manage.js';
import { readStaff } from '#lib/server/church-staff.js';
import { personKey } from '#lib/server/person-key.js';
import { getProfile, isEmptyProfile, loadDirectory, setHidden } from '#lib/server/profiles.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	const directory = can(locals.roles, 'team.directory');
	// The leaders' views: the AV Roster (rota.read) and the Creative rota (a lead of Creative, an
	// admin or the pastor, to read). Each is started now, beside the directory, and streamed.
	const mayRoster = can(locals.roles, 'rota.read');
	const mayCreative = mayView(locals, 'creative') && can(locals.roles, 'rota.read', 'creative');
	const mayBand =
		can(locals.roles, 'band.people') && bandOn(await getHubSettings(env.DB).catch(() => null));
	const mayChoir = can(locals.roles, 'choir.manage');
	// Anyone with none of them gets the old refusal.
	if (!directory && !mayRoster && !mayCreative && !mayBand && !mayChoir)
		requireCan(locals, 'team.directory', url);
	const leaders = {
		...(mayRoster ? { roster: streamed(() => rosterDesk(locals), null) } : {}),
		...(mayCreative ? { creative: streamed(() => creativeDesk(locals), null) } : {}),
		// Worship's views: the band's people (band.people, and nothing of it while the band rota is
		// off) and the choir list (choir.manage).
		...(mayBand ? { bandPeople: streamed(() => bandPeopleDesk(locals), null) } : {}),
		...(mayChoir ? { choir: streamed(() => choirDesk(locals), null) } : {})
	};
	// "Add to the team" on a sign-up (?from=<number>): the add form starts with its answers.
	const from = url.searchParams.get('from');
	const signup = from ? await signupPrefill(locals.roles, from) : null;
	// A leader without the directory (the pastor may lack it) gets only the views above.
	if (!directory)
		return {
			directory,
			people: [],
			teams: [],
			staff: [],
			mineEmpty: false,
			peopleLink: mayRoster,
			manages: [],
			moderate: false,
			...leaders
		};
	const me = personKey(locals);
	// The Youth account is a hub setting; only whoever may change a team's members needs it.
	const youthOn = can(locals.roles, 'teams.lead') && (await youthAccountOn(env.DB));
	const [people, teams, mine, staff] = await Promise.all([
		loadDirectory(env.DB, {
			person: me,
			moderate: can(locals.roles, 'profiles.moderate'),
			added: shownAddedTeams(locals.roles),
			manages: managedTeams(locals.roles, youthOn),
			all: mayRoster
		}),
		peopleTeams(env.DB, locals.roles, { salt: pickSalt(), youthOn }),
		getProfile(env.DB, me),
		// The published Church staff list only, never the working copy.
		readStaff(env.DB)
	]);
	return {
		directory,
		// Who leads Youth is said on no card (people-list.ts `leaderTags`), so the data leaves it out.
		people: people.map((p) => ({ ...p, leads: p.leads.filter((t) => t !== 'youth') })),
		teams,
		staff,
		mineEmpty: isEmptyProfile(mine),
		// Coordinators already see contact details on the person's page in the coordinator area.
		peopleLink: mayRoster,
		// The teams whose jobs they may mark someone for, in that person's panel (person-edit.ts).
		manages: marksTeams(locals.roles),
		moderate: can(locals.roles, 'profiles.moderate'),
		...(signup ? { signup } : {}),
		...leaders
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
	// The AV Roster's two writes (roster.edit) and the Creative rota's six, under names of their own.
	...rosterPageActions,
	...creativePageActions,
	// The band's five and the choir list's three, the same functions their old addresses post to.
	...bandPeopleNewActions,
	...choirNewActions,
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
