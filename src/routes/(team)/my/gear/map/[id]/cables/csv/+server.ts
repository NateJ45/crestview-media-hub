// The cable schedule as a CSV download (gear.read): plain fields, no names of people. `?kind=`
// keeps one kind of cable. Read only.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { cableRows, cablesCsv, csvFileName } from '#lib/gear-cables.js';
import { LINE_KINDS, type LineKind } from '#lib/gear-map.js';
import { requireCan } from '#lib/server/guards.js';
import { getViewMap } from '#lib/server/gear-maps.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url, params }) => {
	requireCan(locals, 'gear.read', url);
	const map = await getViewMap(env.DB, params.id);
	if (!map) error(404, 'That map is not here any more.');
	const kind = url.searchParams.get('kind') ?? '';
	const only = (LINE_KINDS as readonly string[]).includes(kind) ? (kind as LineKind) : null;
	const rows = cableRows(map).filter((r) => !only || r.kind === only);
	return new Response(cablesCsv(rows), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="${csvFileName(map.room, only ? `${only} cables` : 'cable schedule')}"`,
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
