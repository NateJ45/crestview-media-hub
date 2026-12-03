// The youth OK-to-post list (README "Social desk", youth account; migration 0122). Young people
// who are not hub users, cleared to be recognisable in youth posts because a guardian's
// permission is on file in the youth leader's own records: a first name and the hub's reference
// only. Needs the hub setting "Youth account" on (404 otherwise) and social.youth.oversee to
// read (youth approvers, coordinators, admins); adding and ending are social.youth.approve.
// Every load and action checks both. Never a youth creator. The person is locals.rota.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { requireYouthOn } from '#lib/server/hub-settings.js';
import { addOk, endOk, listOk } from '#lib/server/youth-ok.js';
import { END_REASONS, FIRST_NAME_MAX, FIRST_NAME_WORDS } from '#lib/youth-ok.js';
import type { Actions, PageServerLoad } from './$types';

const first = (by: string | null | undefined) => (by ?? '').split(/\s+/)[0] ?? '';

export const load: PageServerLoad = async ({ locals, url, setHeaders, depends }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	depends('social:ok-list');
	await requireYouthOn(env.DB);
	requireCan(locals, 'social.youth.oversee', url);
	const entries = await listOk(env.DB);
	return {
		live: entries
			.filter((e) => !e.ended)
			.map((e) => ({
				id: e.id,
				firstName: e.firstName,
				by: first(e.recordedBy),
				at: e.recordedAt,
				posts: e.posts
			})),
		ended: entries
			.filter((e) => e.ended)
			.map((e) => ({
				id: e.id,
				firstName: e.firstName,
				by: first(e.ended!.by),
				at: e.ended!.at,
				reason: e.ended!.reason
			})),
		canManage: can(locals.roles, 'social.youth.approve'),
		reasons: END_REASONS,
		nameMax: FIRST_NAME_MAX
	};
};

const WORDS: Record<string, string> = {
	name: FIRST_NAME_WORDS,
	missing: 'That entry is not on the list any more. Reload to see the latest.',
	ended: 'That entry has already ended.',
	reason: 'Pick why it ends.'
};

export const actions: Actions = {
	add: async ({ request, locals, url }) => {
		await requireYouthOn(env.DB);
		const { rota } = requireCan(locals, 'social.youth.approve', url);
		const f = await request.formData();
		if (f.get('confirm') !== 'on')
			return fail(400, { message: 'Tick that the permission form is on file first.' });
		const r = await addOk(env.DB, f.get('firstName'), rota);
		return r.ok
			? { added: { id: r.entry.id, firstName: r.entry.firstName } }
			: fail(400, { message: WORDS[r.problem] });
	},
	end: async ({ request, locals, url }) => {
		await requireYouthOn(env.DB);
		const { rota } = requireCan(locals, 'social.youth.approve', url);
		const f = await request.formData();
		const r = await endOk(env.DB, String(f.get('id') ?? ''), f.get('reason'), rota);
		return r.ok ? { ended: r.entry.id } : fail(400, { message: WORDS[r.problem] });
	}
};
