// Adding someone to a team and taking them off, posted from "Your team" (/admin/people/team) and
// from People (/my/team/people). One place, so the two pages cannot disagree. `teams.lead` opens the
// door and team-admin.ts decides which team and which row: a lead changes members of their own team
// and never a lead. Nothing is emailed, and taking someone off archives the row.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { listPeople } from './db.js';
import { joinedFrom } from './enquiry-board.js';
import { requireCan } from './guards.js';
import { personKey } from './person-key.js';
import { addMember, removeMember } from './team-admin.js';
import { resolvePersonKey } from './teams-screen.js';

interface Event {
	request: Request;
	locals: App.Locals;
	url: URL;
}

export const pickSalt = () => env.BETTER_AUTH_SECRET ?? '';

const said = (r: { ok: boolean; status?: number; message: string }) =>
	r.ok
		? { ok: true as const, message: r.message }
		: fail((r.status as 400 | 403 | 404 | 409) ?? 400, { message: r.message });

export const teamMemberActions = {
	teamAdd: async ({ request, locals, url }: Event) => {
		const { rota } = requireCan(locals, 'teams.lead', url);
		const form = await request.formData();
		// A Roster person arrives as an opaque key, never a name; someone off the Roster by
		// the name and address the lead typed.
		const key = String(form.get('personKey') ?? '').trim();
		let person: string | null = null;
		if (key) {
			person = await resolvePersonKey(await listPeople(env.DB), pickSalt(), key);
			if (!person) return fail(400, { message: 'Choose someone from the list.' });
		}
		const added = await addMember(
			env.DB,
			{ rota, roles: locals.roles, short: true },
			{
				person,
				name: form.get('name'),
				email: form.get('email'),
				team: form.get('team'),
				level: form.get('level')
			}
		);
		// Opened from a sign-up, that sign-up says Joined in the same press.
		const joined =
			added.ok &&
			(await joinedFrom(locals.roles, form.get('enquiry'), rota || personKey(locals)).catch(
				() => false
			));
		return said(
			joined ? { ...added, message: `${added.message} Their sign-up says Joined.` } : added
		);
	},
	teamRemove: async ({ request, locals, url }: Event) => {
		const { rota } = requireCan(locals, 'teams.lead', url);
		const id = (await request.formData()).get('id');
		return said(await removeMember(env.DB, { rota, roles: locals.roles, short: true }, id));
	}
};
