// The brand kit's files shelf: upload logos, templates and example pictures, archive one that is
// no longer wanted (never deleted). A list item points at a file by id. Layout guards do not
// cover form actions, so the load and every action check 'brand.edit'.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import {
	archiveBrandFile,
	listBrandFiles,
	storeBrandFile,
	unarchiveBrandFile
} from '#lib/server/brand.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'brand.edit', url);
	const [files, archived] = await Promise.all([
		listBrandFiles(env.DB),
		listBrandFiles(env.DB, { archived: true })
	]);
	return { files, archived };
};

const ID = /^[0-9a-f]{32}$/;

export const actions: Actions = {
	upload: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'brand.edit', url);
		const form = await request.formData();
		const file = form.get('file');
		if (!(file instanceof File) || !file.size)
			return fail(400, { message: 'Choose a file first.' });
		const r = await storeBrandFile(env.DB, env.MEDIA, file, rota);
		if (!r.ok) return fail(400, { message: r.problem });
		return { message: `Added ${r.file.name}. Pick it from a list's File field.` };
	},
	archive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'brand.edit', url);
		const id = String((await request.formData()).get('id') ?? '');
		if (!ID.test(id) || !(await archiveBrandFile(env.DB, id, rota)))
			return fail(400, { message: 'That file is not there.' });
		return { message: 'Put away. Lists that use it keep working until you change them.' };
	},
	unarchive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'brand.edit', url);
		const id = String((await request.formData()).get('id') ?? '');
		if (!ID.test(id) || !(await unarchiveBrandFile(env.DB, id, rota)))
			return fail(400, { message: 'That file is not there.' });
		return { message: 'Brought back.' };
	}
};
