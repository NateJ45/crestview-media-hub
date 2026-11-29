// The coordinators' side of the library (library.manage): every document, what still needs
// typing, and the archive. Archive, never delete.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { listLibrary, setLibraryArchived } from '#lib/server/library.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'library.manage', url);
	const [docs, archived] = await Promise.all([
		listLibrary(env.DB, { priv: true }),
		listLibrary(env.DB, { priv: true, archived: true })
	]);
	return { docs, archived };
};

export const actions: Actions = {
	// Layout loads do not guard form actions, so check here too.
	unarchive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'library.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await setLibraryArchived(env.DB, rota, id, false))
			? { message: 'Back in the library.' }
			: fail(404, { message: 'That document is not in the archive any more.' });
	}
};
