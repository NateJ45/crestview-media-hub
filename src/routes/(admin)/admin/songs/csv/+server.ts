// The song log for a date range as a CSV for the CCLI reporting site: one row per song (default)
// or, with ?rows=uses, one row per use. Titles, writers, CCLI numbers and counts only: no lyrics
// and no names of people. Endpoints sit under the (admin) layout but its load does not guard
// them, so check here.
import { env } from 'cloudflare:workers';
import { rangeOf, songReport, summaryCsv, usesCsv } from '#lib/licensing.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { listSongs, usesBetween } from '#lib/server/licensing.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'songs.manage', url);
	const { from, to } = rangeOf(url, todayIso());
	const [songs, uses] = await Promise.all([listSongs(env.DB), usesBetween(env.DB, from, to)]);
	const perUse = url.searchParams.get('rows') === 'uses';
	const body = perUse
		? usesCsv(songs, uses, from, to)
		: summaryCsv(songReport(songs, uses, from, to));
	return new Response(body, {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="song-use-${perUse ? 'uses-' : ''}${from}-to-${to}.csv"`,
			'cache-control': 'private, no-store'
		}
	});
};
