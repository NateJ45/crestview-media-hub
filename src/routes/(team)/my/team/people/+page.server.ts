// The team directory (/my/team, capability team.directory): who everyone is and what they do.
// Signed-in team members only, the worship team included (2026-12-09); church staff do not have it. Contact
// details are in the data only where the person switched them on (loadDirectory), never away
// dates. The Church staff list (staff.edit, published only) sits under the team. Coordinators
// (profiles.moderate) may hide or show again a picture or words.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { readStaff } from '#lib/server/church-staff.js';
import { personKey } from '#lib/server/person-key.js';
import { getProfile, isEmptyProfile, loadDirectory, setHidden } from '#lib/server/profiles.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'team.directory', url);
	depends('rota:data');
	const me = personKey(locals);
	const [people, mine, staff] = await Promise.all([
		loadDirectory(env.DB, { person: me, moderate: can(locals.roles, 'profiles.moderate') }),
		getProfile(env.DB, me),
		// The published Church staff list only, never the working copy.
		readStaff(env.DB)
	]);
	return {
		people,
		staff,
		mineEmpty: isEmptyProfile(mine),
		// Coordinators already see contact details on the person's page in the coordinator area.
		peopleLink: can(locals.roles, 'rota.read'),
		moderate: can(locals.roles, 'profiles.moderate')
	};
};

export const actions: Actions = {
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
