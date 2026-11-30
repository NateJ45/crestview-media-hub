// The coordinators' side of the library (library.manage): every document, what still needs
// typing, and the archive. Archive, never delete.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { listLibrary, setLibraryArchived } from '#lib/server/library.js';
import { answerFlags, openFlags } from '#lib/server/library-flags.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'library.manage', url);
	const [docs, archived] = await Promise.all([
		listLibrary(env.DB, { priv: true }),
		listLibrary(env.DB, { priv: true, archived: true })
	]);
	const titles = new Map(docs.map((d) => [d.id, d.title]));
	// Documents a volunteer flagged as out of date, oldest first.
	const flags = (await openFlags(env.DB)).flatMap((f) => {
		const title = titles.get(f.docId);
		return title ? [{ docId: f.docId, title, count: f.count, notes: f.notes }] : [];
	});
	return { docs, archived, flags };
};

export const actions: Actions = {
	// "It is still right": answers every open flag on the document and stamps its Checked date.
	stillRight: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'library.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		const n = await answerFlags(env.DB, id, rota);
		return n
			? { message: 'Marked as checked.' }
			: fail(404, { message: 'Nobody had flagged that one.' });
	},
	// Layout loads do not guard form actions, so check here too.
	unarchive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'library.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await setLibraryArchived(env.DB, rota, id, false))
			? { message: 'Back in the library.' }
			: fail(404, { message: 'That document is not in the archive any more.' });
	}
};
