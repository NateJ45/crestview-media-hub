// One file of music added to a song or a service (docs/FEATURE-RULES.md "Music files"): the raw
// bytes, with what it is in a header, so a phone can show its progress. The picker sends several
// one after another. For `worship.manage` only, on a date still to come.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { checkDetails, MUSIC_MAX_BYTES, TOO_BIG } from '#lib/music.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { addMusicFile, musicPlace } from '#lib/server/music-store.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const no = (status: number, message: string) => json({ message }, { status });

export const POST: RequestHandler = async ({ locals, url, request }) => {
	const w = requireCan(locals, 'worship.manage', url);
	if (request.headers.get('content-type') !== 'application/octet-stream')
		return no(415, 'That did not arrive as a file. Try again.');
	let h: Record<string, unknown>;
	try {
		// In a header, not the address: a file's name never lands in a log.
		h = JSON.parse(decodeURIComponent(request.headers.get('x-music') ?? '')) ?? {};
	} catch {
		return no(400, 'That did not arrive whole. Try again.');
	}
	const field = (k: string) => (typeof h[k] === 'string' ? h[k] : '');
	if (Number(request.headers.get('content-length')) > MUSIC_MAX_BYTES) return no(413, TOO_BIG);
	const d = checkDetails({
		label: field('label'),
		part: field('part'),
		songKey: field('songKey')
	});
	if (!d.ok) return no(400, d.message);
	const place =
		field('date') < todayIso()
			? null
			: await musicPlace(env.DB, {
					date: field('date'),
					serviceId: field('serviceId'),
					service: field('service'),
					itemId: field('itemId')
				});
	if (!place) return no(404, 'That song is not in the order any more. Reload the page.');
	const bytes = new Uint8Array(await request.arrayBuffer());
	const r = await addMusicFile(
		env.DB,
		env.MEDIA,
		place,
		{ label: d.label, part: d.part, songKey: d.songKey, bytes, name: field('name') },
		w.rota || w.user.name || 'Leader'
	);
	return r.ok ? json({ id: r.id }) : no(400, r.message);
};
