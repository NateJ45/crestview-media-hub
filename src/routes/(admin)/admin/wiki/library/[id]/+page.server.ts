// Change one library document, replace its file, or take it off the library (library.manage).
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { getLibraryItem, setLibraryArchived } from '#lib/server/library.js';
import { editFromForm } from '#lib/server/library-form.js';
import { libraryFormOptions } from '#lib/server/library-options.js';
import type { Actions, PageServerLoad } from './$types';

const GONE = 'That document is not in the library any more.';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'library.manage', url);
	const doc = await getLibraryItem(env.DB, params.id, { priv: true });
	if (!doc || doc.archivedAt) error(404, GONE);
	return { doc, ...(await libraryFormOptions(env.DB, doc.id)) };
};

export const actions: Actions = {
	save: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'library.manage', url);
		let f: FormData;
		try {
			f = await request.formData();
		} catch {
			return fail(400, { problems: { file: 'That did not arrive. Try a smaller file.' } });
		}
		const r = await editFromForm(env, rota, params.id, f);
		if (r.ok) return { id: r.id, title: r.title, searchable: r.searchable };
		if ('missing' in r) return fail(404, { problems: { title: GONE } });
		return fail(400, { problems: r.problems });
	},
	archive: async ({ locals, url, params }) => {
		const { rota } = requireCan(locals, 'library.manage', url);
		if (!(await setLibraryArchived(env.DB, rota, params.id, true)))
			return fail(404, { message: GONE });
		redirect(303, '/admin/wiki?kind=documents&view=archived');
	}
};
