// MP4 reading and Range parsing for library videos. Placeholder MP4s only (mp4.testutil.ts).
import { describe, expect, it } from 'vitest';
import { isH264, looksLikeMp4, mp4Info, parseRange } from './media-video';
import { sniffMedia } from './media';
import { fakeJpeg, fakeMp4 } from './mp4.testutil';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const webp = new Uint8Array([...'RIFF\0\0\0\0WEBPVP8 '].map((c) => c.charCodeAt(0)));

describe('sniffing', () => {
	it('names each file from its first bytes, never from its name', () => {
		expect(sniffMedia(fakeMp4())).toBe('video/mp4');
		expect(sniffMedia(fakeJpeg())).toBe('image/jpeg');
		expect(sniffMedia(png)).toBe('image/png');
		expect(sniffMedia(webp)).toBe('image/webp');
		expect(sniffMedia(new TextEncoder().encode('<html>not a video</html>'))).toBeNull();
	});

	it('wants an ftyp box first with a size that fits', () => {
		const b = fakeMp4();
		expect(looksLikeMp4(b)).toBe(true);
		expect(looksLikeMp4(b.slice(0, 10))).toBe(false);
		const moved = b.slice();
		moved.set([0x66, 0x72, 0x65, 0x65], 4); // 'free' where 'ftyp' should be
		expect(looksLikeMp4(moved)).toBe(false);
		const huge = b.slice();
		new DataView(huge.buffer).setUint32(0, 0xffffff);
		expect(looksLikeMp4(huge)).toBe(false);
	});
});

describe('mp4Info', () => {
	it('reads width, height, duration and codec', () => {
		expect(mp4Info(fakeMp4({ width: 1280, height: 720, seconds: 12 }))).toEqual({
			width: 1280,
			height: 720,
			duration: 12,
			codec: 'avc1',
			fastStart: true
		});
	});

	it('reads the 64-bit header, skips a sound track, and notices mdat first', () => {
		const i = mp4Info(fakeMp4({ v1: true, sound: true, mdatFirst: true, seconds: 5 }));
		expect(i).toMatchObject({ width: 1920, height: 1080, duration: 5, fastStart: false });
	});

	it('tells H.264 from other codecs', () => {
		expect(isH264(mp4Info(fakeMp4())!.codec)).toBe(true);
		expect(isH264(mp4Info(fakeMp4({ codec: 'hvc1' }))!.codec)).toBe(false);
	});

	it('gives null when the boxes are missing or cut short', () => {
		const b = fakeMp4();
		expect(mp4Info(b.slice(0, 60))).toBeNull();
		expect(mp4Info(fakeJpeg())).toBeNull();
		expect(mp4Info(fakeMp4({ width: 0 }))).toBeNull();
	});
});

describe('parseRange', () => {
	const size = 1000;
	it('sends the whole file without a usable header', () => {
		expect(parseRange(null, size)).toBeNull();
		expect(parseRange('', size)).toBeNull();
		expect(parseRange('items=0-10', size)).toBeNull();
		expect(parseRange('bytes=-', size)).toBeNull();
		expect(parseRange('bytes=0-1,5-9', size)).toBeNull();
		expect(parseRange('bytes=abc-def', size)).toBeNull();
		expect(parseRange('bytes=20-10', size)).toBeNull();
	});
	it('answers a start and an end, clamping the end', () => {
		expect(parseRange('bytes=0-1', size)).toEqual({ start: 0, end: 1 });
		expect(parseRange('bytes=100-199', size)).toEqual({ start: 100, end: 199 });
		expect(parseRange('bytes=900-5000', size)).toEqual({ start: 900, end: 999 });
	});
	it('answers an open-ended range and a suffix', () => {
		expect(parseRange('bytes=500-', size)).toEqual({ start: 500, end: 999 });
		expect(parseRange('bytes=-200', size)).toEqual({ start: 800, end: 999 });
		expect(parseRange('bytes=-5000', size)).toEqual({ start: 0, end: 999 });
	});
	it('refuses a range that starts past the end', () => {
		expect(parseRange('bytes=1000-', size)).toBe('unsatisfiable');
		expect(parseRange('bytes=4000-4100', size)).toBe('unsatisfiable');
		expect(parseRange('bytes=-0', size)).toBe('unsatisfiable');
	});
});
