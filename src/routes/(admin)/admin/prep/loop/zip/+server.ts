// "Download as a ZIP in order" for ProPresenter: the loop as it stands today (live slides only,
// countdown first), one numbered file each. Signed in, 'loop.manage'. It only reads: nothing is
// written and nothing is sent. A whole ZIP is built in memory, so it is refused above a size
// that would not fit (the loop is meant to be a dozen slides, not a library).
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { audit, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { getMedia, isVideo, mediaKey, videoKey } from '#lib/server/media.js';
import { loopFor } from '#lib/server/prep.js';
import { zipName } from '#lib/prep.js';
import { makeZip, type ZipEntry } from '#lib/zip.js';
import type { RequestHandler } from './$types';

const MAX_BYTES = 60 * 1024 * 1024;

export const GET: RequestHandler = async ({ locals, url }) => {
	const { rota } = requireCan(locals, 'loop.manage', url);
	const today = todayIso();
	const slides = await loopFor(env.DB, today);
	if (!slides.length) error(404, 'There are no slides on the loop today.');
	const entries: ZipEntry[] = [];
	let total = 0;
	for (const [i, s] of slides.entries()) {
		const m = await getMedia(env.DB, s.media);
		if (!m) continue;
		const video = isVideo(m);
		const key = video ? videoKey(m.id) : mediaKey(m.id, m.sizes[m.sizes.length - 1] ?? 0);
		const obj = await env.MEDIA.get(key);
		if (!obj) continue;
		const data = new Uint8Array(await obj.arrayBuffer());
		total += data.length;
		if (total > MAX_BYTES) error(413, 'The loop is too big for one ZIP. End a few slides first.');
		entries.push({ name: zipName(i, s.title, video ? 'mp4' : 'jpg'), data });
	}
	if (!entries.length) error(404, 'There are no slides on the loop today.');
	await audit(env.DB, rota, 'prep.loop.zip', { count: entries.length });
	return new Response(makeZip(entries), {
		headers: {
			'content-type': 'application/zip',
			'content-disposition': `attachment; filename="announcement-loop-${today}.zip"`,
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
