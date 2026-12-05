// Send one media library file from R2, whole (200) or one byte range (206), for the media
// route. Split out so the Range handling is tested against an in-memory bucket
// (media-serve.spec.ts). Videos always say `Accept-Ranges: bytes`: iOS Safari asks for
// `bytes=0-1` first and will not play a video whose server cannot answer it.
import { parseRange } from './media-video';

/**
 * A released picture or video is kept for a day, then checked again with its ETag (a 304 costs
 * no body). A day, not a year, so a picture that is held back or withdrawn stops showing.
 */
export const PUBLIC_MEDIA_CACHE = 'public, max-age=86400, must-revalidate';

/** An If-None-Match header names this ETag (or is `*`). */
function etagMatches(header: string | null | undefined, etag: string): boolean {
	if (!header) return false;
	const bare = (t: string) => t.trim().replace(/^W\//, '');
	return header.split(',').some((t) => t.trim() === '*' || bare(t) === bare(etag));
}

export async function mediaResponse(
	bucket: R2Bucket,
	key: string,
	opts: {
		range: string | null;
		type: string;
		cache: string;
		ranged?: boolean;
		/** The request's If-None-Match: a match answers 304 with no body. */
		ifNoneMatch?: string | null;
	}
): Promise<Response | null> {
	const head = await bucket.head(key);
	if (!head) return null;
	const size = head.size;
	const headers = new Headers({
		'content-type': head.httpMetadata?.contentType ?? opts.type,
		'cache-control': opts.cache,
		'x-content-type-options': 'nosniff'
	});
	if (head.httpEtag) headers.set('etag', head.httpEtag);
	if (head.httpEtag && etagMatches(opts.ifNoneMatch, head.httpEtag)) {
		headers.delete('content-type');
		return new Response(null, { status: 304, headers });
	}
	// Videos, and anything the caller asks (the document library's large PDFs).
	const ranged = opts.ranged ?? opts.type.startsWith('video/');
	if (ranged) headers.set('accept-ranges', 'bytes');
	const r = ranged ? parseRange(opts.range, size) : null;
	if (r === 'unsatisfiable') {
		headers.set('content-range', `bytes */${size}`);
		return new Response(null, { status: 416, headers });
	}
	if (r) {
		const obj = await bucket.get(key, { range: { offset: r.start, length: r.end - r.start + 1 } });
		if (!obj || !('body' in obj)) return null;
		headers.set('content-range', `bytes ${r.start}-${r.end}/${size}`);
		headers.set('content-length', String(r.end - r.start + 1));
		return new Response(obj.body, { status: 206, headers });
	}
	const obj = await bucket.get(key);
	if (!obj || !('body' in obj)) return null;
	headers.set('content-length', String(size));
	return new Response(obj.body, { status: 200, headers });
}
