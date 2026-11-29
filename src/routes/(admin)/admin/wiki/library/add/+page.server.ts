// Add to the library (library.manage), made for a phone: a photo or file, kind, room, save.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { addFromForm } from '#lib/server/library-form.js';
import { libraryFormOptions } from '#lib/server/library-options.js';
import { todayIso } from '#lib/server/db.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'library.manage', url);
	return libraryFormOptions(env.DB);
};

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'library.manage', url);
		let f: FormData;
		try {
			f = await request.formData();
		} catch {
			return fail(400, { problems: { file: 'That did not arrive. Try a smaller file.' } });
		}
		const r = await addFromForm(env, rota, f, todayIso());
		if (r.ok) return { id: r.id, title: r.title, searchable: r.searchable };
		return fail(400, { problems: 'problems' in r ? r.problems : {} });
	}
};
