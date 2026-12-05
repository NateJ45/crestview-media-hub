// The team's licences and subscriptions (licences.manage). Names, what each covers, a renewal
// date, a role who looks after it and the provider's public page: never a price, account number,
// login or key. Nothing goes to the Sheet or by email. Archive, never delete.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import {
	createLicence,
	listLicences,
	setLicenceArchived,
	updateLicence
} from '#lib/server/licensing.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'licences.manage', url);
	const [live, archived] = await Promise.all([
		listLicences(env.DB),
		listLicences(env.DB, { archived: true })
	]);
	return { today: todayIso(), licences: live, archived };
};

const GONE = 'That licence is not there any more. Reload the page.';

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'licences.manage', url);
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const input = {
			name: field('name'),
			covers: field('covers'),
			renewsOn: field('renewsOn'),
			keptBy: field('keptBy'),
			link: field('link')
		};
		const id = field('id');
		const r = id
			? await updateLicence(env.DB, rota, id, input)
			: await createLicence(env.DB, rota, input);
		if (r.ok) return { message: id ? 'Saved.' : 'Added to the list.' };
		if ('missing' in r) return fail(404, { message: GONE });
		return fail(400, { problems: r.problems });
	},
	archive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'licences.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await setLicenceArchived(env.DB, rota, id, true))
			? { message: 'Archived. It is in the Archived view if you need it back.' }
			: fail(404, { message: GONE });
	},
	unarchive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'licences.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await setLicenceArchived(env.DB, rota, id, false))
			? { message: 'Back on the list.' }
			: fail(404, { message: GONE });
	}
};
