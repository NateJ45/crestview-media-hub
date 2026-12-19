// The brand kit's files shelf (upload a logo, template or example picture; put one away, bring it
// back; never deleted). It lives under the list editor that uses the files
// (/admin/content/brand/[list], "Files", `fileUpload`, `fileArchive`, `fileUnarchive`); the old
// page /admin/content/brand/files forwards there and keeps exporting the old action names
// (`upload`, `archive`, `unarchive`) for a tab left open on the old build. Layout guards do not
// cover form actions, so the load and every action check 'brand.edit' themselves.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import {
	archiveBrandFile,
	listBrandFiles,
	storeBrandFile,
	unarchiveBrandFile
} from '#lib/server/brand.js';

/** The files in use and the ones put away: only for someone who may edit the kit. */
export async function brandShelfLoad(locals: App.Locals, url: URL) {
	requireCan(locals, 'brand.edit', url);
	const [files, archived] = await Promise.all([
		listBrandFiles(env.DB),
		listBrandFiles(env.DB, { archived: true })
	]);
	return { files, archived };
}

const ID = /^[0-9a-f]{32}$/;
type Ev = { request: Request; locals: App.Locals; url: URL };

async function upload({ request, locals, url }: Ev) {
	const { rota } = requireCan(locals, 'brand.edit', url);
	const form = await request.formData();
	const file = form.get('file');
	if (!(file instanceof File) || !file.size) return fail(400, { message: 'Choose a file first.' });
	const r = await storeBrandFile(env.DB, env.MEDIA, file, rota);
	if (!r.ok) return fail(400, { message: r.problem });
	return { message: `Added ${r.file.name}. Pick it from the File field.` };
}

async function archive({ request, locals, url }: Ev) {
	const { rota } = requireCan(locals, 'brand.edit', url);
	const id = String((await request.formData()).get('id') ?? '');
	if (!ID.test(id) || !(await archiveBrandFile(env.DB, id, rota)))
		return fail(400, { message: 'That file is not there.' });
	return { message: 'Put away. Lists that use it keep working until you change them.' };
}

async function unarchive({ request, locals, url }: Ev) {
	const { rota } = requireCan(locals, 'brand.edit', url);
	const id = String((await request.formData()).get('id') ?? '');
	if (!ID.test(id) || !(await unarchiveBrandFile(env.DB, id, rota)))
		return fail(400, { message: 'That file is not there.' });
	return { message: 'Brought back.' };
}

/** The names the list editor's page posts to (they must not clash with the list's own actions). */
export const brandFileActions = {
	fileUpload: upload,
	fileArchive: archive,
	fileUnarchive: unarchive
};

/** The old page's names, kept for a tab open on the old build. */
export const brandFilesOldActions = { upload, archive, unarchive };
