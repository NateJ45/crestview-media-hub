// Serving library files from R2 whole or by byte range (what iOS Safari needs to play a video).
import { describe, expect, it } from 'vitest';
import { mediaResponse } from './media-serve';
import { fakeMp4 } from './mp4.testutil';

function bucket(files: Record<string, Uint8Array>) {
	const meta = (key: string) => ({
		size: files[key].length,
		httpEtag: `"${key}"`,
		httpMetadata: { contentType: key.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg' }
	});
	return {
		async head(key: string) {
			return files[key] ? meta(key) : null;
		},
		async get(key: string, opts?: { range?: { offset: number; length: number } }) {
			const b = files[key];
			if (!b) return null;
			const part = opts?.range
				? b.slice(opts.range.offset, opts.range.offset + opts.range.length)
				: b;
			return { ...meta(key), body: new Blob([part as Uint8Array<ArrayBuffer>]).stream() };
		}
	} as unknown as R2Bucket;
}

const video = fakeMp4({ payload: 2000 });
const r2 = bucket({ 'media/v/video.mp4': video, 'media/p/1200.jpg': new Uint8Array(50) });
const opts = (range: string | null, type = 'video/mp4') => ({
	range,
	type,
	cache: 'public, max-age=31536000, immutable'
});
const body = async (r: Response) => new Uint8Array(await r.arrayBuffer());

describe('mediaResponse', () => {
	it('sends a whole video with Accept-Ranges and the long cache', async () => {
		const r = (await mediaResponse(r2, 'media/v/video.mp4', opts(null)))!;
		expect(r.status).toBe(200);
		expect(r.headers.get('accept-ranges')).toBe('bytes');
		expect(r.headers.get('content-length')).toBe(String(video.length));
		expect(r.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
		expect(r.headers.get('content-type')).toBe('video/mp4');
		expect((await body(r)).length).toBe(video.length);
	});

	it('answers the bytes=0-1 probe iOS sends first', async () => {
		const r = (await mediaResponse(r2, 'media/v/video.mp4', opts('bytes=0-1')))!;
		expect(r.status).toBe(206);
		expect(r.headers.get('content-range')).toBe(`bytes 0-1/${video.length}`);
		expect(r.headers.get('content-length')).toBe('2');
		expect(await body(r)).toEqual(video.slice(0, 2));
	});

	it('answers a middle range, an open-ended range and a suffix', async () => {
		const mid = (await mediaResponse(r2, 'media/v/video.mp4', opts('bytes=100-199')))!;
		expect(mid.status).toBe(206);
		expect(await body(mid)).toEqual(video.slice(100, 200));

		const open = (await mediaResponse(r2, 'media/v/video.mp4', opts('bytes=1000-')))!;
		expect(open.headers.get('content-range')).toBe(
			`bytes 1000-${video.length - 1}/${video.length}`
		);
		expect(await body(open)).toEqual(video.slice(1000));

		const tail = (await mediaResponse(r2, 'media/v/video.mp4', opts('bytes=-10')))!;
		expect(await body(tail)).toEqual(video.slice(-10));
	});

	it('says 416 for a range past the end, and ignores a malformed one', async () => {
		const past = (await mediaResponse(r2, 'media/v/video.mp4', opts('bytes=999999-')))!;
		expect(past.status).toBe(416);
		expect(past.headers.get('content-range')).toBe(`bytes */${video.length}`);

		const junk = (await mediaResponse(r2, 'media/v/video.mp4', opts('bytes=x-y')))!;
		expect(junk.status).toBe(200);
	});

	it('sends pictures whole, without range support', async () => {
		const r = (await mediaResponse(r2, 'media/p/1200.jpg', opts('bytes=0-1', 'image/jpeg')))!;
		expect(r.status).toBe(200);
		expect(r.headers.get('accept-ranges')).toBeNull();
	});

	it('gives null for a missing file', async () => {
		expect(await mediaResponse(r2, 'media/none/video.mp4', opts(null))).toBeNull();
	});
});
