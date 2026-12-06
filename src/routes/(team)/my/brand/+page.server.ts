// The brand kit (docs/REFERENCE.md "Brand kit"): everything someone making a graphic needs, read-only.
// Logos, colours with a copy button, fonts (links only), templates, do and don't, a voice note.
// Lists are `brand-list` documents over the code defaults (src/lib/brand.ts); files come from
// the brand shelf (`brand_files`) and are served by /brand-file/<id> for `brand.read` only.
// Nothing here writes: editing is /admin/content/brand (`brand.edit`).
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { fileIdOf } from '#lib/brand.js';
import { getBrandFilesMany, getBrandKit } from '#lib/server/brand.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'brand.read', url);
	const kit = await getBrandKit(env.DB);
	// Name and kind of each file an item points at; an archived or missing file is just absent.
	const ids = new Set<string>();
	for (const list of Object.values(kit))
		for (const it of list) if (fileIdOf(it)) ids.add(fileIdOf(it));
	// One query for all of them (it was a read per file).
	const found = await getBrandFilesMany(env.DB, [...ids]);
	const files: Record<string, { name: string; mime: string; bytes: number }> = {};
	for (const f of found)
		if (f.status === 'active') files[f.id] = { name: f.name, mime: f.mime, bytes: f.bytes };
	return { kit, files, mayEdit: can(locals.roles, 'brand.edit') };
};
